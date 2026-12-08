<?php
/**
 * ORL International Hospital - General & Department Inquiry Controller
 * Called by submitInquiry() in public/assets/js/script.js.
 */
require_once __DIR__ . '/security.php';
orl_guard_request();
require_once __DIR__ . '/mail_helper.php';

$name     = orl_field('name', 100);
$email    = filter_var(orl_field('email', 150), FILTER_VALIDATE_EMAIL) ?: '';
$mobile   = orl_clean_mobile($_POST['mobile'] ?? '');
$service  = orl_field('subject', 150);
$location = orl_field('location', 150);
$message  = orl_text('message');
$source   = orl_field('source', 300, $_SERVER['HTTP_REFERER'] ?? 'Website');

if ($mobile === '') {
    orl_json(['success' => false, 'message' => 'Please enter a valid 10-digit mobile number.']);
}

try {
    $mailer = new HospitalMailer();
    $result = $mailer->sendLead([
        'type'     => 'Website Inquiry' . ($service ? " ($service)" : ''),
        'name'     => $name,
        'mobile'   => $mobile,
        'email'    => $email,
        'service'  => $service,
        'location' => $location,
        'message'  => $message,
        'source'   => $source
    ]);

    orl_json([
        'success' => true,
        'message' => 'Thank you for your inquiry! Our healthcare team will contact you shortly.',
        'status'  => $result['mail_status']
    ]);
} catch (Exception $e) {
    orl_json([
        'success' => false,
        'message' => 'Something went wrong while sending your inquiry. Please call +919311449825.'
    ]);
}
