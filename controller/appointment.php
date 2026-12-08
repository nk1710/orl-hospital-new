<?php
/**
 * ORL International Hospital - Appointment Controller
 * Called by submitAppointment() in public/assets/js/script.js.
 */
require_once __DIR__ . '/security.php';
orl_guard_request();
require_once __DIR__ . '/mail_helper.php';

$name    = orl_field('name', 100);
$mobile  = orl_clean_mobile($_POST['mobile'] ?? '');
$email   = filter_var(orl_field('email', 150), FILTER_VALIDATE_EMAIL) ?: '';
$doctor  = orl_field('doctor', 100, 'Not Specified') ?: 'Not Specified';
$dept    = orl_field('designation', 100, 'General') ?: 'General';
$date    = orl_field('booking_on', 30, 'Not Specified') ?: 'Not Specified';
$time    = orl_field('time_slot', 50, 'Not Specified') ?: 'Not Specified';
$address = orl_field('address', 200);
$message = orl_text('remark');
$source  = orl_field('source', 300, $_SERVER['HTTP_REFERER'] ?? 'Website');

if ($name === '') {
    orl_json(['success' => false, 'message' => 'Please enter your name.']);
}
if ($mobile === '') {
    orl_json(['success' => false, 'message' => 'Please enter a valid 10-digit mobile number.']);
}

$attachment = orl_safe_attachment('attachment');

try {
    $mailer = new HospitalMailer();
    $result = $mailer->sendLead([
        'type'     => 'Appointment Request',
        'name'     => $name,
        'mobile'   => $mobile,
        'email'    => $email,
        'doctor'   => $doctor,
        'service'  => $dept,
        'date'     => $date,
        'time'     => $time,
        'location' => $address,
        'message'  => $message,
        'source'   => $source
    ], $attachment);

    orl_json([
        'success' => true,
        'message' => 'Your appointment request has been submitted successfully! Our team will contact you shortly to confirm.',
        'status'  => $result['mail_status']
    ]);
} catch (Exception $e) {
    orl_json([
        'success' => false,
        'message' => 'Unable to process appointment right now. Please call us directly at +919311449825.'
    ]);
}
