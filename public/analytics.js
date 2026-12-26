/* Simple POS — optional, anonymous demo analytics (PostHog).
 *
 * The token lives in this file as a build placeholder. Our hosted demo deploy
 * replaces `__POSTHOG_TOKEN__` with the project's public token at build time
 * (GitHub Actions secret). Forks and buyer deployments build from source with
 * the placeholder still in place, so the loader detects it and does nothing:
 * no token, no script, no events, no network calls.
 *
 * What the hosted demo sends (and nothing else):
 *   $pageview        — page loads on pos.cideworks.com
 *   button_tap       — anonymous button taps, labelled by the button's text or
 *                      aria-label (first 80 characters); no other attributes
 *   sale_completed   — that a demo sale was recorded (no sale data attached)
 *
 * Privacy: `person_profiles: "identified_only"` (anonymous ids only, no
 * profiles built), autocapture off, session replay off, Do Not Track
 * respected. Local development (localhost, 127.0.0.1, file://) never sends.
 */
(function () {
  var TOKEN = "__POSTHOG_TOKEN__";
  var HOST = "https://eu.i.posthog.com";

  if (typeof window === "undefined") return;
  if (!TOKEN || TOKEN.indexOf("__") === 0) return; // not configured -> stay silent
  var proto = location.protocol;
  if (proto !== "https:" && proto !== "http:") return;
  if (location.hostname === "localhost" || location.hostname === "127.0.0.1") return;
  if (navigator.doNotTrack === "1" || window.doNotTrack === "1") return;

  // Official posthog-js loader snippet.
  !function (t, e) {
    var o, n, p, r;
    e.__SV || (window.posthog = e, e._i = [], e.init = function (i, s, a) {
      function g(t, e) {
        var o = e.split(".");
        2 == o.length && (t = t[o[0]], e = o[1]);
        t[e] = function () { t.push([e].concat(Array.prototype.slice.call(arguments, 0))); };
      }
      (p = t.createElement("script")).type = "text/javascript";
      p.crossOrigin = "anonymous";
      p.async = true;
      p.src = s.api_host.replace(".i.posthog.com", "-assets.i.posthog.com") + "/static/array.js";
      (r = t.getElementsByTagName("script")[0]).parentNode.insertBefore(p, r);
      var u = e;
      void 0 !== a ? u = e[a] = [] : a = "posthog";
      u.people = u.people || [];
      Object.defineProperty(u, "toString", { configurable: true, enumerable: true, writable: true, value: function (t) { var e = "posthog"; return "posthog" !== a && (e += "." + a), t || (e += " (stub)"), e; } });
      Object.defineProperty(u.people, "toString", { configurable: true, enumerable: true, writable: true, value: function () { return u.toString(1) + ".people (stub)"; } });
      o = "init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagResult isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug".split(" ");
      for (n = 0; n < o.length; n++) g(u, o[n]);
      e._i.push([i, s, a]);
    }, e.__SV = 1);
  }(document, window.posthog || []);

  posthog.init(TOKEN, {
    api_host: HOST,
    defaults: "2026-08-30",
    capture_pageview: true,
    person_profiles: "identified_only",
    autocapture: false,
    disable_session_recording: true,
    respect_dnt: true
  });

  document.addEventListener("click", function (e) {
    if (!window.posthog) return;
    var el = e.target && e.target.closest ? e.target.closest("button, [role=button]") : null;
    if (!el) return;
    var label = (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 80);
    if (!label) return;
    posthog.capture("button_tap", { label: label });
  });

  document.addEventListener("pos:sale", function () {
    if (!window.posthog) return;
    posthog.capture("sale_completed");
  });
})();
