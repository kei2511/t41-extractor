<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function respond(int $status, array $body): void {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    respond(405, ['error' => 'Gunakan POST.']);
}
if (strtok($_SERVER['CONTENT_TYPE'] ?? '', ';') !== 'application/json') {
    respond(415, ['error' => 'Kirim data JSON.']);
}
$body = file_get_contents('php://input', false, null, 0, 64001);
if (strlen($body) > 64000) respond(413, ['error' => 'Teks terlalu panjang untuk sekali pemeriksaan.']);
$input = json_decode($body, true);
$text = $input['text'] ?? null;
if (!is_string($text) || trim($text) === '') respond(400, ['error' => 'Pilih teks untuk diperiksa.']);

$model = getenv('OLLAMA_MODEL');
if (!$model) respond(503, ['error' => 'Model Ollama belum diatur di server.']);
$url = rtrim(getenv('OLLAMA_BASE_URL') ?: 'http://127.0.0.1:11434', '/');
$payload = [
    'model' => $model, 'stream' => false, 'format' => 'json',
    'messages' => [
        ['role' => 'system', 'content' => file_get_contents(__DIR__ . '/../review-prompt.txt')],
        ['role' => 'user', 'content' => json_encode(['text' => $text, 'context' => $input['context'] ?? null], JSON_UNESCAPED_UNICODE)]

    ]
];
$options = stream_context_create(['http' => [
    'method' => 'POST', 'header' => "Content-Type: application/json\r\n",
    'content' => json_encode($payload), 'timeout' => 120, 'follow_location' => 0
]]);
$result = @file_get_contents($url . '/api/chat', false, $options);
if ($result === false) respond(503, ['error' => 'Periksa apakah Ollama aktif dan model sudah diunduh.']);
$content = json_decode($result, true)['message']['content'] ?? '';
$invalid = ['error' => 'AI sudah menjawab, tapi format sarannya tidak bisa dibaca.', 'raw' => $content];
$items = is_string($content) ? (json_decode($content)->suggestions ?? null) : null;
if (!is_array($items)) respond(502, $invalid);
$suggestions = [];
foreach ($items as $item) {
    $before = $item->before ?? null;
    $after = $item->after ?? null;
    if (!is_string($before) || trim($before) === '' || !str_contains($text, $before)) respond(502, $invalid);
    if (is_string($item->note ?? null) && trim($item->note) !== '') {
        $suggestions[] = ['before' => $before, 'note' => $item->note];
    } elseif (is_string($after) && trim($after) !== '' && $after !== $before) {
        $suggestions[] = ['before' => $before, 'after' => $after];
    } else {
        respond(502, $invalid);
    }
}
respond(200, ['suggestions' => $suggestions, 'raw' => $content]);
