<?php
/**
 * ORL International Hospital - Quick Connect & Sticky Action Controller
 * Called by submitStickyConnect() in public/assets/js/script.js.
 */
require_once __DIR__ . '/security.php';
orl_guard_request();
require_once __DIR__ . '/mail_helper.php';

$name   = orl_field('name', 100, 'Patient') ?: 'Patient';
$mobile = orl_clean_mobile($_POST['mobile'] ?? '');
$type   = orl_field('type', 50, 'Direct Connect') ?: 'Direct Connect';
$source = orl_field('source', 300, $_SERVER['HTTP_REFERER'] ?? 'Website');

if ($mobile === '') {
    orl_json(['success' => false, 'message' => 'Please enter a valid 10-digit mobile number.']);
}

try {
    $mailer = new HospitalMailer();
    $result = $mailer->sendLead([
        'type'    => "Quick Connect Request ($type)",
        'name'    => $name,
        'mobile'  => $mobile,
        'message' => "Patient requested instant connection via $type.",
        'source'  => $source
    ]);

    $redirect = 'thank-you.html';
    $lowerType = strtolower($type);
    if (strpos($lowerType, 'whats') !== false) {
        $redirect = 'https://api.whatsapp.com/send?phone=919311449825&text=' . urlencode("Hi ORL Hospital, My name is $name ($mobile). I would like to consult with a specialist.");
    } elseif (strpos($lowerType, 'call') !== false || strpos($lowerType, 'phone') !== false) {
        $redirect = 'tel:+919311449825';
    }

    orl_json([
        'success'  => true,
        'message'  => 'Connecting...',
        'redirect' => $redirect,
        'status'   => $result['mail_status']
    ]);
} catch (Exception $e) {
    orl_json([
        'success' => false,
        'message' => 'Connection failed. Please call +919311449825 directly.'
    ]);
}
