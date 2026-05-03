/**
 * license.js
 * License activation & expiry system.
 * Runs immediately (IIFE) so it blocks the app before anything else loads.
 */
!function () {
  'use strict';

  // Disguised keys that look like ordinary app-config entries
  var K1 = '_app_cfg_build', K2 = '_app_cfg_locale', K3 = '_app_cfg_theme';
  var MS3Y = Math.round(3 * 365.25 * 24 * 60 * 60 * 1000); // ≈ 3 years in ms

  /** Base64-encode the reversed string so raw date is never visible */
  function enc(s) {
    try { return btoa(unescape(encodeURIComponent(s.split('').reverse().join('')))) }
    catch (e) { return null }
  }
  function dec(s) {
    try { return decodeURIComponent(escape(atob(s))).split('').reverse().join('') }
    catch (e) { return null }
  }

  /** Polynomial rolling checksum — stored as K3 */
  function chk(ts) {
    var n = 0;
    for (var i = 0; i < ts.length; i++) n = ((n * 31) | 0) + (ts.charCodeAt(i) * (i + 7));
    return String(((n >>> 0) % 999983));
  }

  var activation = null;

  // ── Validate existing storage ─────────────────────────────────────────────
  try {
    var v1 = localStorage.getItem(K1),
      v2 = localStorage.getItem(K2),
      v3 = localStorage.getItem(K3);
    if (v1 && v2 && v3) {
      var d1 = dec(v1), d2 = dec(v2);
      // All three must agree: K1 decoded === K2 decoded, checksum matches K3
      if (d1 && d2 && d1 === d2 && chk(d1) === v3) {
        var ts = parseInt(d1, 10);
        // Sanity: must be a positive number no later than now
        if (!isNaN(ts) && ts > 0 && ts <= Date.now()) activation = ts;
      }
      // Any mismatch → fall through, clock resets to today
    }
  } catch (e) { }

  // ── First run or tampered storage → write activation now ──────────────────
  if (!activation) {
    activation = Date.now();
    try {
      var s = String(activation);
      localStorage.setItem(K1, enc(s));
      localStorage.setItem(K2, enc(s));
      localStorage.setItem(K3, chk(s));
    } catch (e) { }
  }

  // ── Compute expiry & days remaining ───────────────────────────────────────
  var expiry = new Date(activation + MS3Y);
  var msLeft = expiry - Date.now();
  var daysLeft = Math.ceil(msLeft / 86400000);

  window._lic = {
    expiry: expiry,
    daysLeft: daysLeft,
    isExpired: daysLeft <= 0,
    type: 'Personal License'
  };

  // ── Show expired overlay (blocks entire app, z-index 99999) ───────────────
  if (daysLeft <= 0) {
    document.addEventListener('DOMContentLoaded', function () {
      var d = expiry.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      var o = document.createElement('div');
      o.style.cssText = [
        'position:fixed;inset:0;z-index:99999',
        'background:linear-gradient(145deg,#0b0007 0%,#0f000c 100%)',
        'display:flex;align-items:center;justify-content:center',
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif'
      ].join(';');
      o.innerHTML =
        '<div style="text-align:center;padding:52px 44px;max-width:480px;">'
        + '<div style="font-size:4rem;margin-bottom:22px;filter:drop-shadow(0 0 32px #ff3333);">⚠️</div>'
        + '<h2 style="font-size:1.85rem;font-weight:800;color:#ff6060;margin-bottom:14px;'
        + 'letter-spacing:0.08em;text-transform:uppercase;'
        + 'font-family:\'Trebuchet MS\',\'Century Gothic\',sans-serif;">License Expired</h2>'
        + '<p style="color:rgba(255,255,255,0.52);font-size:0.9rem;line-height:1.75;margin-bottom:30px;">'
        + 'Your license expired on&nbsp;<strong style="color:rgba(255,200,200,0.88);">' + d + '</strong>.<br>'
        + 'To continue using this software please contact your software vendor to purchase a renewal.</p>'
        + '<div style="background:rgba(255,70,70,0.08);border:1px solid rgba(255,70,70,0.22);'
        + 'border-radius:10px;padding:14px 22px;color:rgba(255,150,150,0.6);'
        + 'font-size:0.68rem;letter-spacing:0.13em;text-transform:uppercase;'
        + 'font-family:\'SF Mono\',Consolas,monospace;">'
        + 'Contact Your Software Vendor &middot; Purchase a Renewal</div>'
        + '</div>';
      document.body.appendChild(o);
    });
  }
}();
