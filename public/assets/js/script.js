/*
 * ORL International Hospital - site forms & buttons.
 *
 * Handlers called from page markup (onclick/onchange):
 *   inquiry(), submitInquiry(), submitAppointment(), submitStickyConnect(),
 *   logPopup(), log(), getSpecialization(), getDate(), showAddress(), notification()
 *
 * Some pages declare `let site_url / upload_path / no_image / home_image` inline,
 * so this file must never re-declare those names (that is a SyntaxError which
 * would stop this whole file). It only reads them through typeof checks.
 */
(function () {
  'use strict';

  // Folder of the current page, e.g. "http://127.0.0.1:8000" or "https://www.orlinternationalhospital.com".
  // Always same-origin, so forms work locally and on the live site.
  var BASE = window.location.href.split(/[?#]/)[0].replace(/\/[^\/]*$/, '');
  var ENDPOINTS = {
    inquiry: BASE + '/controller/enquiry.php?action=submit_inquiry',
    appointment: BASE + '/controller/appointment.php',
    sticky: BASE + '/controller/log.php?action=submit_sticky'
  };
  var THANK_YOU = BASE + '/thank-you.html';
  var HOSPITAL_ADDRESS = 'ORL International Hospital, Plot No. 89, Pocket - 1, Jasola Vihar, New Delhi - 110025';
  var DEFAULT_IMAGE = 'uploads/page/698af669634d0.jpg';
  var DEFAULT_OPD = [10, 20]; // 10:00 AM - 8:00 PM

  /* ---------- notifications ---------- */
  function notification(type, message) {
    var box = document.getElementById('orl-toast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'orl-toast';
      box.setAttribute('role', 'alert');
      box.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:20000;' +
        'max-width:92vw;padding:12px 20px;border-radius:8px;color:#fff;font-size:15px;' +
        'box-shadow:0 6px 24px rgba(0,0,0,.25);transition:opacity .3s;opacity:0';
      document.body.appendChild(box);
    }
    box.style.background = type === 'success' ? '#198754' : (type === 'info' ? '#1f186c' : '#c62828');
    box.textContent = message;
    box.style.opacity = '1';
    clearTimeout(box._t);
    box._t = setTimeout(function () { box.style.opacity = '0'; }, 4500);
  }

  /* ---------- helpers ---------- */
  function relativeAsset(url) {
    if (!url) return '';
    // Images passed from markup often point at the live domain; serve them from this site instead.
    return String(url).replace(/^https?:\/\/(www\.)?orlinternationalhospital\.com\//, '');
  }

  function cleanMobile(v) {
    var d = String(v || '').replace(/\D/g, '');
    if (d.length === 12 && d.indexOf('91') === 0) d = d.slice(2);
    if (d.length === 11 && d.charAt(0) === '0') d = d.slice(1);
    return d;
  }

  function validate(form) {
    var name = form.querySelector('[name="name"]');
    var mobile = form.querySelector('[name="mobile"]');
    var email = form.querySelector('[name="email"]');
    if (name && name.value.trim().length < 2) {
      name.focus();
      return 'Please enter your name.';
    }
    if (mobile) {
      var m = cleanMobile(mobile.value);
      if (!/^[6-9]\d{9}$/.test(m)) {
        mobile.focus();
        return 'Please enter a valid 10-digit mobile number.';
      }
      mobile.value = m;
    }
    if (email && email.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
      email.focus();
      return 'Please enter a valid email address.';
    }
    var doctor = form.querySelector('select[name="doctor"]');
    if (doctor && !doctor.value) {
      doctor.focus();
      return 'Please choose a doctor.';
    }
    return '';
  }

  // Posts a form as multipart (supports file attachments) and handles the JSON reply.
  function send(form, url, onSuccess) {
    var error = validate(form);
    if (error) { notification('error', error); return; }

    var btn = form.querySelector('.ajax-btn') || form.querySelector('[type="submit"]');
    if (btn && btn.disabled) return; // already sending
    var btnHtml = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Sending...';
    }
    function restore() {
      if (btn) { btn.disabled = false; btn.innerHTML = btnHtml; }
    }

    var data = new FormData(form);
    // appointment.php reads the department from "designation"; the homepage form calls it "subject".
    if (!data.get('designation') && data.get('subject')) data.append('designation', data.get('subject'));
    if (!data.get('source')) data.append('source', window.location.href);

    fetch(url, { method: 'POST', body: data, credentials: 'same-origin' })
      .then(function (r) {
        return r.text().then(function (t) {
          try { return JSON.parse(t); } catch (e) { throw new Error('Bad response (' + r.status + ')'); }
        });
      })
      .then(function (res) {
        restore();
        if (res && res.success) {
          if (window.gtag) window.gtag('event', 'generate_lead', { form_id: form.id || 'form' });
          onSuccess(res);
        } else {
          notification('error', (res && res.message) || 'Something went wrong. Please call +91 7428 122 164.');
        }
      })
      .catch(function (err) {
        restore();
        if (window.console) console.error('Form submit failed:', err);
        notification('error', 'Could not send right now. Please call us at +91 7428 122 164.');
      });
  }

  function findForm(ids) {
    for (var i = 0; i < ids.length; i++) {
      var f = document.getElementById(ids[i]);
      if (f) return f;
    }
    return null;
  }

  /* ---------- enquiry popup / "Book your appointment" buttons ---------- */
  function inquiry(image, subject, catalog) {
    var modalEl = document.getElementById('ajaxModal');
    var userClicked = arguments.length > 0;

    if (!modalEl || typeof bootstrap === 'undefined') {
      // This page has no popup: send the visitor to the full booking page instead.
      if (!userClicked) return; // automatic popup (homepage timer) - do nothing
      var q = '';
      if (subject) {
        q = /^dr\.?\s/i.test(subject) ? '?doctor=' : '?service=';
        q += encodeURIComponent(subject.replace(/&amp;/g, '&'));
      }
      window.location.href = BASE + '/book-appointment.html' + q;
      return;
    }

    var form = document.getElementById('ajax-form-popup');
    if (form) {
      var subj = form.querySelector('[name="subject"]');
      if (subj && subject) subj.value = subject.replace(/&amp;/g, '&');
      var cat = form.querySelector('[name="catalog"]');
      if (cat) cat.value = catalog || '';
    }
    var img = document.getElementById('popup-image');
    if (img) img.src = relativeAsset(image) || DEFAULT_IMAGE;
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
  }

  // is_popup: 1 = enquiry popup, 2 = landing form, otherwise the page's contact form.
  function submitInquiry(is_popup) {
    var order = is_popup == 1 ? ['ajax-form-popup', 'ajax-form'] :
      is_popup == 2 ? ['ajax-form-landing', 'ajax-form'] : ['ajax-form', 'ajax-form-popup'];
    var form = findForm(order) || document.querySelector('form.contact__form');
    if (!form) { notification('error', 'Form not found. Please call +91 7428 122 164.'); return; }
    send(form, ENDPOINTS.inquiry, function () { window.location.href = THANK_YOU; });
  }

  // is_popup: 1 = full booking page form, otherwise the homepage quick form.
  function submitAppointment(is_popup) {
    var form = findForm(is_popup == 1 ? ['appointment-popup', 'appointment-form'] : ['appointment-form', 'appointment-popup']);
    if (!form) { notification('error', 'Form not found. Please call +91 7428 122 164.'); return; }
    send(form, ENDPOINTS.appointment, function () { window.location.href = THANK_YOU; });
  }

  /* ---------- sticky quick-connect (WhatsApp / Call) ---------- */
  function logPopup(type) {
    var t = document.getElementById('sticky_type');
    if (t) t.value = type;
    var c = document.getElementById('connect_on');
    if (c) c.textContent = type;
    var m = document.getElementById('stickyIconModal');
    if (m && typeof bootstrap !== 'undefined') bootstrap.Modal.getOrCreateInstance(m).show();
  }

  function submitStickyConnect() {
    var form = document.getElementById('sticky-form');
    if (!form) return;
    send(form, ENDPOINTS.sticky, function (res) {
      var m = document.getElementById('stickyIconModal');
      if (m && typeof bootstrap !== 'undefined') bootstrap.Modal.getOrCreateInstance(m).hide();
      window.location.href = res.redirect || THANK_YOU;
    });
  }

  // Click tracking for the phone / WhatsApp / email links. Never blocks the link itself.
  function log(type) {
    try {
      if (window.gtag) window.gtag('event', 'contact_click', { method: String(type || '') });
    } catch (e) { /* ignore */ }
    return true;
  }

  /* ---------- booking page: doctor -> department, date -> time slots ---------- */
  function getSpecialization(sel) {
    sel = sel || document.getElementById('doctor');
    if (!sel) return;
    var opt = sel.options[sel.selectedIndex];
    var dept = document.getElementById('designation');
    if (opt && dept) {
      var wanted = opt.getAttribute('data-designation') || '';
      var match = null;
      for (var i = 0; i < dept.options.length; i++) {
        var o = dept.options[i];
        if (o.getAttribute('data-doctor') === opt.value) { match = o; break; }
        if (!match && wanted && o.value.trim().toLowerCase() === wanted.toLowerCase()) match = o;
      }
      if (!match && wanted) {
        match = new Option(wanted, wanted);
        dept.add(match);
      }
      if (match) dept.value = match.value;
    }
    var date = document.getElementById('booking_on');
    getDate(date ? date.value : '');
  }

  function formatHour(h) {
    var ampm = h % 24 >= 12 ? 'PM' : 'AM';
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return (h12 < 10 ? '0' : '') + h12 + ':00 ' + ampm;
  }

  function getDate(value) {
    var slotSel = document.getElementById('time_slot');
    if (!slotSel) return;
    var doctorSel = document.getElementById('doctor');
    var opt = doctorSel ? doctorSel.options[doctorSel.selectedIndex] : null;
    var range = DEFAULT_OPD;
    var opd = opt && opt.getAttribute('data-opd'); // e.g. "17-20"
    if (opd && /^\d+-\d+$/.test(opd)) range = opd.split('-').map(Number);

    var now = new Date();
    var isToday = false;
    if (value) {
      var d = new Date(value + 'T00:00:00');
      isToday = d.toDateString() === now.toDateString();
    }
    var previous = slotSel.value;
    slotSel.innerHTML = '';
    slotSel.add(new Option(value ? 'Select time slot' : 'Choose a date first', ''));
    if (value) {
      for (var h = range[0]; h < range[1]; h++) {
        if (isToday && h <= now.getHours()) continue;
        var label = formatHour(h) + ' - ' + formatHour(h + 1);
        slotSel.add(new Option(label, label));
      }
      if (slotSel.options.length === 1) slotSel.options[0].text = 'No slots left today - choose another date';
    }
    if (previous) slotSel.value = previous;
    showAddress(slotSel);
  }

  function showAddress() {
    var addr = document.getElementById('address');
    if (addr && !addr.value) addr.value = HOSPITAL_ADDRESS;
  }

  function initBookingPage() {
    var form = document.getElementById('appointment-popup');
    if (!form) return;
    var date = document.getElementById('booking_on');
    if (date) {
      var t = new Date();
      var iso = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
      date.min = iso;
      if (date.value && date.value < iso) date.value = '';
    }
    var params = new URLSearchParams(window.location.search);
    var doctor = params.get('doctor');
    var service = params.get('service');
    var docSel = document.getElementById('doctor');
    if (doctor && docSel) {
      for (var i = 0; i < docSel.options.length; i++) {
        if (docSel.options[i].value.toLowerCase() === doctor.toLowerCase()) { docSel.selectedIndex = i; break; }
      }
    }
    if (service) {
      var remark = form.querySelector('[name="remark"]');
      if (remark && !remark.value) remark.value = 'Enquiry about: ' + service;
    }
    getSpecialization(docSel);
    showAddress();
  }

  /* ---------- expose for inline onclick/onchange attributes ---------- */
  window.notification = notification;
  window.inquiry = inquiry;
  window.submitInquiry = submitInquiry;
  window.submitAppointment = submitAppointment;
  window.logPopup = logPopup;
  window.submitStickyConnect = submitStickyConnect;
  window.log = log;
  window.getSpecialization = getSpecialization;
  window.getDate = getDate;
  window.showAddress = showAddress;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBookingPage);
  } else {
    initBookingPage();
  }
})();

// Keep the footer copyright year current.
(function () {
  var y = String(new Date().getFullYear());
  document.querySelectorAll('.orl-year').forEach(function (el) { el.textContent = y; });
})();
