import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

interface FirebaseClientConfig {
  apiKey: string;
  projectId: string;
  firestoreDatabaseId: string;
}

const PRIMARY_ADMIN_EMAILS = new Set([
  'bdraselsikder@gmail.com',
  'posttangail@gmail.com',
]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

function loadFirebaseConfig(): FirebaseClientConfig {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  return JSON.parse(raw) as FirebaseClientConfig;
}

function detectImageExtension(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }
  // GIF: GIF87a or GIF89a
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38
  ) {
    return 'gif';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

async function verifyAdminIdToken(
  idToken: string,
  config: FirebaseClientConfig
): Promise<{ uid: string; email: string } | null> {
  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
      config.apiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!lookupRes.ok) {
    return null;
  }

  const lookupJson = (await lookupRes.json()) as {
    users?: Array<{
      localId?: string;
      email?: string;
      emailVerified?: boolean;
    }>;
  };

  const account = lookupJson.users?.[0];
  if (!account || !account.localId || !account.email || !account.emailVerified) {
    return null;
  }

  if (PRIMARY_ADMIN_EMAILS.has(account.email.toLowerCase())) {
    return { uid: account.localId, email: account.email };
  }

  // Secondary admin check via Firestore REST API using caller's ID token
  const dbId = encodeURIComponent(config.firestoreDatabaseId || '(default)');
  const uid = encodeURIComponent(account.localId);
  const adminDocRes = await fetch(
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      config.projectId
    )}/databases/${dbId}/documents/admins/${uid}`,
    {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    }
  );

  if (!adminDocRes.ok) {
    return null;
  }

  return { uid: account.localId, email: account.email };
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC32_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function getDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const dosDate =
    ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const dosTime =
    (date.getHours() << 11) |
    (date.getMinutes() << 5) |
    Math.floor(date.getSeconds() / 2);
  return { dosTime, dosDate };
}

interface ZipEntryInput {
  name: string;
  data: Buffer;
  mtime?: Date;
}

function buildZipBuffer(entries: ZipEntryInput[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanName = entry.name.replace(/^\/+/, '').replace(/\\/g, '/');
    const nameBuf = Buffer.from(cleanName, 'utf-8');
    const rawData = entry.data;
    const deflated = zlib.deflateRawSync(rawData);
    const useDeflate = deflated.length < rawData.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? deflated : rawData;
    const checksum = crc32(rawData);
    const { dosTime, dosDate } = getDosDateTime(entry.mtime || new Date());

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed: 2.0
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    nameBuf.copy(localHeader, 30);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE((3 << 8) | 20, 4); // Unix + v2.0
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    localParts.push(localHeader, payload);
    centralParts.push(centralHeader);
    offset += localHeader.length + payload.length;
  }

  const centralDirBuffer = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuffer, eocd]);
}

function collectZipEntries(
  baseDir: string,
  excludedDirs: Set<string>,
  currentDir: string = baseDir
): ZipEntryInput[] {
  const resolvedBase = path.resolve(baseDir);
  const resolvedCurrent = path.resolve(currentDir);
  if (
    resolvedCurrent !== resolvedBase &&
    !resolvedCurrent.startsWith(resolvedBase + path.sep)
  ) {
    return [];
  }

  const results: ZipEntryInput[] = [];
  const dirEntries = fs.readdirSync(resolvedCurrent, { withFileTypes: true });

  for (const dirent of dirEntries) {
    if (dirent.isSymbolicLink()) continue;

    const fullPath = path.resolve(resolvedCurrent, dirent.name);
    if (!fullPath.startsWith(resolvedBase + path.sep)) continue;

    if (dirent.isDirectory()) {
      if (excludedDirs.has(dirent.name)) continue;
      results.push(...collectZipEntries(resolvedBase, excludedDirs, fullPath));
    } else if (dirent.isFile()) {
      if (
        dirent.name.startsWith('Screenshot_') ||
        dirent.name === '.DS_Store' ||
        dirent.name === 'Thumbs.db' ||
        dirent.name === '.env' ||
        dirent.name.startsWith('.env.') && dirent.name !== '.env.example'
      ) {
        continue;
      }

      const relPath = path.relative(resolvedBase, fullPath).replace(/\\/g, '/');
      const stat = fs.statSync(fullPath);
      const data = fs.readFileSync(fullPath);
      results.push({ name: relPath, data, mtime: stat.mtime });
    }
  }

  return results;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const firebaseConfig = loadFirebaseConfig();

  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });

  app.use(
    '/uploads',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      next();
    },
    express.static(uploadsDir, {
      maxAge: '7d',
      index: false,
      fallthrough: false,
    })
  );

  app.post(
    '/api/upload',
    express.raw({
      type: Object.keys(ALLOWED_MIME_TO_EXT),
      limit: MAX_UPLOAD_BYTES,
    }),
    async (req, res) => {
      try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
          res.status(401).json({ error: 'অনুমোদিত লগইন প্রয়োজন।' });
          return;
        }

        const idToken = authHeader.slice('Bearer '.length).trim();
        if (!idToken) {
          res.status(401).json({ error: 'অবৈধ টোকেন।' });
          return;
        }

        const admin = await verifyAdminIdToken(idToken, firebaseConfig);
        if (!admin) {
          res
            .status(403)
            .json({ error: 'শুধুমাত্র যাচাইকৃত এডমিন ছবি আপলোড করতে পারবেন।' });
          return;
        }

        const contentType = (req.headers['content-type'] || '')
          .split(';')[0]
          .trim()
          .toLowerCase();

        if (!ALLOWED_MIME_TO_EXT[contentType]) {
          res.status(400).json({
            error: 'শুধুমাত্র JPG, PNG, WebP অথবা GIF ছবি আপলোড করা যাবে।',
          });
          return;
        }

        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          res.status(400).json({ error: 'কোনো ছবির ফাইল পাওয়া যায়নি।' });
          return;
        }

        const detectedExt = detectImageExtension(req.body);
        if (!detectedExt) {
          res.status(400).json({
            error: 'ফাইলটি বৈধ ছবি হিসেবে শনাক্ত করা যায়নি।',
          });
          return;
        }

        const fileName = `${crypto.randomUUID()}.${detectedExt}`;
        const targetPath = path.resolve(uploadsDir, fileName);
        if (!targetPath.startsWith(uploadsDir + path.sep)) {
          res.status(400).json({ error: 'অবৈধ ফাইল পাথ।' });
          return;
        }

        await fs.promises.writeFile(targetPath, req.body);
        res.status(201).json({ url: `/uploads/${fileName}` });
      } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ error: 'ছবি সংরক্ষণ করতে সমস্যা হয়েছে।' });
      }
    }
  );

  app.get('/api/export-zip', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'অনুমোদিত লগইন প্রয়োজন।' });
        return;
      }

      const idToken = authHeader.slice('Bearer '.length).trim();
      if (!idToken) {
        res.status(401).json({ error: 'অবৈধ টোকেন।' });
        return;
      }

      const admin = await verifyAdminIdToken(idToken, firebaseConfig);
      if (!admin) {
        res.status(403).json({
          error: 'শুধুমাত্র যাচাইকৃত এডমিন প্রজেক্ট ZIP ডাউনলোড করতে পারবেন।',
        });
        return;
      }

      const exportType = req.query.type === 'source' ? 'source' : 'cpanel';
      const rootDir = path.resolve(process.cwd());

      let targetDir = rootDir;
      let excludedDirs = new Set<string>([
        'node_modules',
        '.git',
        '.aistudio',
        'uploads',
        'dist',
      ]);
      let downloadName = 'gonokotha-full-project.zip';

      if (exportType === 'cpanel') {
        targetDir = path.resolve(rootDir, 'dist');
        excludedDirs = new Set<string>();
        downloadName = 'gonokotha-cpanel-public_html.zip';

        if (
          !fs.existsSync(targetDir) ||
          !fs.existsSync(path.join(targetDir, 'index.html'))
        ) {
          res.status(400).json({
            error:
              'cPanel বিল্ড ফোল্ডার (dist) এখনো তৈরি হয়নি। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
          });
          return;
        }
      }

      const entries = collectZipEntries(targetDir, excludedDirs);
      if (exportType === 'cpanel' && fs.existsSync(uploadsDir)) {
        const existingNames = new Set(entries.map((e) => e.name));
        const uploadEntries = collectZipEntries(uploadsDir, new Set<string>());
        for (const item of uploadEntries) {
          const prefixedName = `uploads/${item.name}`;
          if (!existingNames.has(prefixedName)) {
            entries.push({ ...item, name: prefixedName });
          }
        }
      }
      if (entries.length === 0) {
        res.status(404).json({ error: 'প্যাকেজ করার মতো কোনো ফাইল পাওয়া যায়নি।' });
        return;
      }

      const zipBuffer = buildZipBuffer(entries);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${downloadName}"`
      );
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(zipBuffer);
    } catch (error) {
      console.error('Export ZIP error:', error);
      res.status(500).json({ error: 'ZIP ফাইল তৈরি করতে সমস্যা হয়েছে।' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
