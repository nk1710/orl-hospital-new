<?php
/**
 * ORL International Hospital - shared spam protection for the public form handlers.
 *
 * orl_guard_request() must run before any lead is processed. It:
 *  - only accepts POST from this site (no cross-site posting),
 *  - silently drops bots that fill the hidden "website" honeypot field,
 *  - limits each IP to ORL_RATE_LIMIT submissions per ORL_RATE_WINDOW seconds.
 */

define('ORL_RATE_LIMIT', 5);
define('ORL_RATE_WINDOW', 600); // 10 minutes
define('ORL_MAX_ATTACHMENT_BYTES', 5 * 1024 * 1024); // 5 MB

function orl_json($data, $status = 200)
{
    http_response_code($status);
    echo json_encode($data);
    exit;
}

function orl_client_ip()
{
    return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
}

/** True when the request comes from a page on this same site (or carries no Origin, e.g. same-origin GET-less posts). */
function orl_same_origin()
{
    $host = strtolower(preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''));
    foreach (['HTTP_ORIGIN', 'HTTP_REFERER'] as $h) {
        if (!empty($_SERVER[$h])) {
            $from = strtolower(parse_url($_SERVER[$h], PHP_URL_HOST) ?? '');
            $strip = function ($x) { return preg_replace('/^www\./', '', $x); };
            return $from !== '' && $strip($from) === $strip($host);
        }
    }
    return false; // browsers always send Origin or Referer on a form POST; scripts often send neither
}

function orl_rate_limited()
{
    $dir = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'orl_rate';
    if (!is_dir($dir)) {
        @mkdir($dir, 0700, true);
    }
    $file = $dir . DIRECTORY_SEPARATOR . hash('sha256', orl_client_ip()) . '.json';
    $now = time();
    $hits = [];
    if (is_file($file)) {
        $hits = json_decode((string) @file_get_contents($file), true) ?: [];
    }
    $hits = array_values(array_filter($hits, function ($t) use ($now) { return $t > $now - ORL_RATE_WINDOW; }));
    if (count($hits) >= ORL_RATE_LIMIT) {
        return true;
    }
    $hits[] = $now;
    @file_put_contents($file, json_encode($hits), LOCK_EX);
    return false;
}

function orl_guard_request()
{
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');

    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        orl_json(['success' => false, 'message' => 'Invalid request.'], 405);
    }
    if (!orl_same_origin()) {
        orl_json(['success' => false, 'message' => 'Please submit the form from our website.'], 403);
    }
    // Honeypot: real visitors never see or fill this field. Pretend success so bots don't adapt.
    if (!empty($_POST['website'])) {
        orl_json(['success' => true, 'message' => 'Thank you! Our team will contact you shortly.']);
    }
    if (orl_rate_limited()) {
        orl_json(['success' => false, 'message' => 'Too many requests. Please wait a few minutes or call +919311449825.'], 429);
    }
}

/** Returns a clean 10-digit Indian mobile number, or '' if invalid. */
function orl_clean_mobile($raw)
{
    $d = preg_replace('/\D/', '', (string) $raw);
    if (strlen($d) === 12 && strpos($d, '91') === 0) $d = substr($d, 2);
    if (strlen($d) === 11 && $d[0] === '0') $d = substr($d, 1);
    return preg_match('/^[6-9]\d{9}$/', $d) ? $d : '';
}

/** Short single-line text field: strip tags/control chars and limit length (also blocks header injection). */
function orl_field($key, $max = 200, $default = '')
{
    if (!isset($_POST[$key])) return $default;
    $v = strip_tags(trim((string) $_POST[$key]));
    $v = preg_replace('/[\r\n\t\x00-\x1F\x7F]+/', ' ', $v);
    return mb_substr($v, 0, $max);
}

/** Multi-line text field (message / remarks). */
function orl_text($key, $max = 2000)
{
    if (!isset($_POST[$key])) return '';
    $v = strip_tags(trim((string) $_POST[$key]));
    $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/', '', $v);
    return mb_substr($v, 0, $max);
}

/** Accepts only PDF / image reports up to ORL_MAX_ATTACHMENT_BYTES. Returns the $_FILES entry or null. */
function orl_safe_attachment($key)
{
    if (!isset($_FILES[$key]) || $_FILES[$key]['error'] === UPLOAD_ERR_NO_FILE) return null;
    $f = $_FILES[$key];
    if ($f['error'] !== UPLOAD_ERR_OK || $f['size'] > ORL_MAX_ATTACHMENT_BYTES) {
        orl_json(['success' => false, 'message' => 'Attachment must be a PDF or image under 5 MB.']);
    }
    $allowed = ['pdf' => 'application/pdf', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
    $ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
    $mime = function_exists('mime_content_type') ? mime_content_type($f['tmp_name']) : ($allowed[$ext] ?? '');
    if (!isset($allowed[$ext]) || $allowed[$ext] !== $mime) {
        orl_json(['success' => false, 'message' => 'Attachment must be a PDF or image under 5 MB.']);
    }
    $f['type'] = $mime;
    $f['name'] = 'report.' . $ext;
    return $f;
}
