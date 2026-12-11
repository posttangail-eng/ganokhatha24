<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$firebaseConfigPath = __DIR__ . '/firebase-config-key.php';
$PRIMARY_ADMINS = ['bdraselsikder@gmail.com', 'posttangail@gmail.com'];
$MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function respondError(int $status, string $message): void {
    http_response_code($status);
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function getAuthHeader(): string {
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
        return (string)$_SERVER['HTTP_AUTHORIZATION'];
    }
    if (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        return (string)$_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    }
    if (function_exists('getallheaders')) {
        $headers = getallheaders();
        foreach ($headers as $k => $v) {
            if (strtolower((string)$k) === 'authorization') {
                return (string)$v;
            }
        }
    }
    return '';
}

function httpRequestJson(string $url, string $method = 'GET', ?array $body = null, array $extraHeaders = []): array {
    $headers = array_merge(['Content-Type: application/json'], $extraHeaders);
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
        curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
        curl_setopt($ch, CURLOPT_TIMEOUT, 15);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
        }
        $resp = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return ['status' => $code, 'data' => is_string($resp) ? json_decode($resp, true) : null];
    }

    $opts = [
        'http' => [
            'method' => $method,
            'header' => implode("\r\n", $headers),
            'timeout' => 15,
            'ignore_errors' => true,
        ],
    ];
    if ($body !== null) {
        $opts['http']['content'] = json_encode($body);
    }
    $ctx = stream_context_create($opts);
    $resp = @file_get_contents($url, false, $ctx);
    $code = 0;
    if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $m)) {
        $code = (int)$m[1];
    }
    return ['status' => $code, 'data' => is_string($resp) ? json_decode($resp, true) : null];
}

$authHeader = getAuthHeader();
if (!str_starts_with($authHeader, 'Bearer ')) {
    respondError(401, 'অনুমোদিত লগইন প্রয়োজন।');
}

$idToken = trim(substr($authHeader, 7));
if ($idToken === '') {
    respondError(401, 'অবৈধ টোকেন।');
}

if (count(explode('.', $idToken)) !== 3) {
    respondError(401, 'অবৈধ টোকেন ফরম্যাট।');
}

if (!file_exists($firebaseConfigPath)) {
    respondError(500, 'সার্ভার কনফিগারেশন পাওয়া যায়নি।');
}
$fbCfg = include $firebaseConfigPath;
$apiKey = is_array($fbCfg) ? (string)($fbCfg['apiKey'] ?? '') : '';
$projectId = is_array($fbCfg) ? (string)($fbCfg['projectId'] ?? '') : '';
$dbId = is_array($fbCfg) ? (string)($fbCfg['dbId'] ?? '(default)') : '(default)';

if ($apiKey === '' || $projectId === '') {
    respondError(500, 'Firebase কনফিগারেশন অসম্পূর্ণ।');
}

$lookup = httpRequestJson(
    'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' . rawurlencode($apiKey),
    'POST',
    ['idToken' => $idToken]
);

if ($lookup['status'] !== 200 || empty($lookup['data']['users'][0])) {
    respondError(401, 'অবৈধ বা মেয়াদোত্তীর্ণ লগইন টোকেন।');
}

$account = $lookup['data']['users'][0];
$uid = (string)($account['localId'] ?? '');
$email = strtolower((string)($account['email'] ?? ''));
$verified = !empty($account['emailVerified']);

if ($uid === '' || $email === '' || !$verified) {
    respondError(403, 'ইমেইল যাচাইকৃত অ্যাকাউন্ট প্রয়োজন।');
}

$isAuthorized = in_array($email, $PRIMARY_ADMINS, true);
if (!$isAuthorized) {
    $adminDocUrl = sprintf(
        'https://firestore.googleapis.com/v1/projects/%s/databases/%s/documents/admins/%s',
        rawurlencode($projectId),
        rawurlencode($dbId),
        rawurlencode($uid)
    );
    $adminRes = httpRequestJson($adminDocUrl, 'GET', null, ['Authorization: Bearer ' . $idToken]);
    $isAuthorized = ($adminRes['status'] === 200);
}

if (!$isAuthorized) {
    respondError(403, 'শুধুমাত্র যাচাইকৃত এডমিন ছবি আপলোড করতে পারবেন।');
}

$raw = file_get_contents('php://input', false, null, 0, $MAX_UPLOAD_BYTES + 1);
if (!is_string($raw) || $raw === '') {
    respondError(400, 'কোনো ছবির ফাইল পাওয়া যায়নি।');
}
if (strlen($raw) > $MAX_UPLOAD_BYTES) {
    respondError(413, 'ছবির আকার ৫ মেগাবাইটের কম হতে হবে।');
}

$imageInfo = @getimagesizefromstring($raw);
if ($imageInfo === false || empty($imageInfo[2])) {
    respondError(400, 'ফাইলটি বৈধ ছবি হিসেবে শনাক্ত করা যায়নি।');
}

$extMap = [
    IMAGETYPE_JPEG => 'jpg',
    IMAGETYPE_PNG => 'png',
    IMAGETYPE_GIF => 'gif',
    IMAGETYPE_WEBP => 'webp',
];
$ext = $extMap[$imageInfo[2]] ?? null;
if ($ext === null) {
    respondError(400, 'শুধুমাত্র JPG, PNG, WebP অথবা GIF ছবি আপলোড করা যাবে।');
}

$uploadsDir = __DIR__ . '/uploads';
if (!is_dir($uploadsDir) && !@mkdir($uploadsDir, 0755, true)) {
    respondError(500, 'আপলোড ফোল্ডার তৈরি করা যায়নি।');
}

$fileName = bin2hex(random_bytes(16)) . '.' . $ext;
$targetPath = $uploadsDir . '/' . $fileName;
if (@file_put_contents($targetPath, $raw) === false) {
    respondError(500, 'ছবি সার্ভারে সংরক্ষণ করা যায়নি।');
}

http_response_code(201);
echo json_encode(['url' => '/uploads/' . $fileName], JSON_UNESCAPED_UNICODE);
