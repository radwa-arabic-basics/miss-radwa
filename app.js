(function () {
  "use strict";
  var C = window.MR_CONFIG || {};
  var sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
  var app = document.getElementById("app");
  var STAGES = {
    foundation: { name: "التأسيس", icon: "🔤", desc: "للأطفال الذين يبدؤون رحلتهم مع الحروف والقراءة والكتابة." },
    primary: { name: "المرحلة الابتدائية", icon: "📘", desc: "مكتبة دروس مستقلة لكل صف من الأول إلى السادس الابتدائي." },
    prep: { name: "المرحلة الإعدادية", icon: "🎓", desc: "مكتبة دروس لكل صف من الصف الأول إلى الثالث الإعدادي." }
  };
  var S = { settings: null, sections: [], playlists: [], session: null, isAdmin: false };

  // ---------- helpers ----------
  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else if (k === "style") el.style.cssText = v;
      else el.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    el.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
  }
  function show(node) { app.textContent = ""; app.appendChild(node); window.scrollTo(0, 0); }
  function safeUrl(u) { return /^https:\/\//i.test(u || "") ? u : ""; }
  function ytId(input) {
    var s = (input || "").trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    var m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([A-Za-z0-9_-]{11})/);
    return m ? m[1] : "";
  }
  function thumbOf(l) { return safeUrl(l.thumbnail_url) || "https://i.ytimg.com/vi/" + l.youtube_id + "/hqdefault.jpg"; }
  function digits(s) { return (s || "").replace(/[^\d]/g, ""); }
  function waLink(s) {
    var d = digits(s);
    if (d.indexOf("00") === 0) d = d.slice(2);
    if (d.length === 11 && d.charAt(0) === "0") d = "20" + d.slice(1);
    return d ? "https://wa.me/" + d : "";
  }
  function telLink(s) {
    var d = digits(s);
    if (!d) return "";
    return "tel:" + (digits(s).length === 11 && d.charAt(0) === "0" ? "+20" + d.slice(1) : "+" + d.replace(/^00/, ""));
  }
  function sectionById(id) { return S.sections.filter(function (x) { return x.id === Number(id); })[0]; }
  function setMeta(title, desc) {
    var n = (S.settings && S.settings.teacher_name) || "ميس رضوى";
    document.title = title ? title + " | " + n : n + " | معلمة اللغة العربية والتأسيس";
    if (desc) { var m = document.querySelector('meta[name="description"]'); if (m) m.setAttribute("content", desc); }
  }
  function note(kind, text) { return h("div", { class: "msg " + kind, role: kind === "err" ? "alert" : "status", text: text }); }

  // ---------- data ----------
  function loadBase() {
    return Promise.all([
      sb.from("site_settings").select("*").eq("id", 1).single(),
      sb.from("sections").select("*").order("stage").order("sort_order"),
      sb.from("playlists").select("*").order("sort_order")
    ]).then(function (r) {
      if (r[0].error) throw r[0].error;
      S.settings = r[0].data;
      S.sections = r[1].data || [];
      S.playlists = r[2].data || [];
      applyChrome();
    });
  }
  function applyChrome() {
    var s = S.settings;
    document.getElementById("brand-name").textContent = s.teacher_name;
    document.getElementById("footer-name").textContent = s.teacher_name;
    document.getElementById("footer-text").textContent = s.footer_text || "";
    var im = document.getElementById("brand-img");
    if (safeUrl(s.photo_url)) { im.src = s.photo_url; im.hidden = false; } else { im.hidden = true; }
  }
  function lessonsQ() { return sb.from("lessons").select("*"); }

  // ---------- components ----------
  function lessonCard(l) {
    var sec = sectionById(l.section_id);
    return h("a", { class: "card", href: "#/lesson/" + l.id },
      h("div", { class: "thumb", style: "background-image:url('" + thumbOf(l).replace(/'/g, "%27") + "')", role: "img", "aria-label": l.title }, h("span", { class: "play", text: "▶" })),
      h("div", { class: "body" }, h("h3", { text: l.title }), sec ? h("span", { class: "badge", text: sec.name }) : null, !l.published ? h("span", { class: "badge", text: " مخفي" }) : null));
  }
  function lessonGrid(list, emptyText) {
    if (!list.length) return h("div", { class: "empty", text: emptyText || "لا توجد دروس هنا حاليًا، سيتم إضافة دروس جديدة قريبًا." });
    return h("div", { class: "grid" }, list.map(lessonCard));
  }
  function crumbs(items) {
    var out = [h("a", { href: "#/", text: "الرئيسية" })];
    items.forEach(function (it) { out.push(" › "); out.push(it.href ? h("a", { href: it.href, text: it.t }) : h("span", { text: it.t })); });
    return h("nav", { class: "crumbs", "aria-label": "مسار التنقل" }, out);
  }
  function contactBox() {
    var s = S.settings, box = h("div", { class: "actions" });
    var out = h("div");
    box.appendChild(h("a", { class: "btn btn-gold", href: "#/contact", text: "تواصلي معي" }));
    box.appendChild(h("button", { class: "btn btn-ghost", type: "button", text: "اعرضي رقم الهاتف", onclick: function () {
      out.textContent = "";
      if (!s.phone) { out.appendChild(h("div", { class: "reveal", text: "سيتم إضافة رقم التواصل قريبًا." })); return; }
      var r = h("div", { class: "reveal" }, h("div", { class: "num", text: s.phone }), h("div", { class: "actions" },
        h("a", { class: "btn btn-primary", href: telLink(s.phone), text: "اتصال" }),
        waLink(s.whatsapp || s.phone) ? h("a", { class: "btn btn-wa", target: "_blank", rel: "noopener", href: waLink(s.whatsapp || s.phone), text: "واتساب" }) : null));
      out.appendChild(r);
    } }));
    if (waLink(s.whatsapp)) box.appendChild(h("a", { class: "btn btn-wa", target: "_blank", rel: "noopener", href: waLink(s.whatsapp), text: "تواصل عبر واتساب" }));
    return h("div", null, box, out);
  }
  function photoEl() { var s = S.settings; return h("div", { class: "photo" }, safeUrl(s.photo_url) ? h("img", { src: s.photo_url, alt: s.teacher_name }) : h("div", { class: "ph", "aria-hidden": "true", text: "👩‍🏫" })); }

  // ---------- public pages ----------
  function pageHome() {
    var s = S.settings; setMeta("", s.hero_text);
    var root = h("div");
    root.appendChild(h("section", { class: "hero" },
      h("div", null, h("span", { class: "tag", text: s.teacher_title }), h("h1", { text: s.hero_title || ("أهلًا بكم عند " + s.teacher_name) }),
        h("p", { text: s.hero_text }), h("p", { class: "muted", text: s.intro }), contactBox()),
      h("div", null, photoEl(), h("h2", { class: "center", text: s.teacher_name }))));
    root.appendChild(h("div", { class: "section-title" }, h("h2", { text: "الأقسام التعليمية" })));
    root.appendChild(h("div", { class: "grid" }, Object.keys(STAGES).map(function (k) {
      return h("a", { class: "card stage-card", href: "#/stage/" + k }, h("div", { class: "ico", text: STAGES[k].icon }), h("h3", { text: STAGES[k].name }), h("p", { class: "muted", text: STAGES[k].desc }));
    })));
    var feat = h("div"), rec = h("div");
    root.appendChild(h("div", { class: "section-title" }, h("h2", { text: "دروس مميزة" }))); root.appendChild(feat);
    root.appendChild(h("div", { class: "section-title" }, h("h2", { text: "أحدث الدروس" }), h("a", { href: "#/library", text: "كل الدروس" }))); root.appendChild(rec);
    show(root);
    lessonsQ().eq("published", true).eq("featured", true).order("created_at", { ascending: false }).limit(6).then(function (r) {
      feat.appendChild(lessonGrid(r.data || [], "لم يتم اختيار دروس مميزة بعد."));
    });
    lessonsQ().eq("published", true).order("created_at", { ascending: false }).limit(8).then(function (r) { rec.appendChild(lessonGrid(r.data || [])); });
  }
  function pageAbout() {
    var s = S.settings; setMeta("من أنا؟", s.about);
    show(h("div", null, crumbs([{ t: "من أنا؟" }]), h("div", { class: "hero" }, h("div", null, h("h1", { text: "من أنا؟" }), h("h2", { text: s.teacher_name }), h("p", { class: "muted", text: s.teacher_title }), h("p", { text: s.about }), h("p", { text: s.intro }), contactBox()), photoEl())));
  }
  function pageStage(key) {
    var st = STAGES[key]; if (!st) return page404();
    setMeta(st.name, st.desc);
    var secs = S.sections.filter(function (x) { return x.stage === key && x.visible; });
    var root = h("div", null, crumbs([{ t: st.name }]), h("h1", { text: st.name }), h("p", { class: "muted", text: st.desc }));
    var grid = h("div", { class: "grid" });
    secs.forEach(function (x) {
      var c = h("a", { class: "card", href: "#/section/" + x.id }, h("div", { class: "body" }, h("h3", { text: x.name }), x.description ? h("p", { class: "muted", text: x.description }) : null, h("span", { class: "badge", text: "..." })));
      grid.appendChild(c);
      sb.from("lessons").select("id", { count: "exact", head: true }).eq("section_id", x.id).eq("published", true).then(function (r) { c.querySelector(".badge").textContent = (r.count || 0) + " درس"; });
    });
    root.appendChild(secs.length ? grid : h("div", { class: "empty", text: "لم تتم إضافة أقسام بعد." }));
    show(root);
  }
  function pageSection(id) {
    var x = sectionById(id); if (!x) return page404();
    setMeta(x.name, "دروس " + x.name);
    var st = STAGES[x.stage];
    var root = h("div", null, crumbs([{ t: st.name, href: "#/stage/" + x.stage }, { t: x.name }]), h("h1", { text: x.name }));
    var body = h("div"); root.appendChild(body); show(root);
    var pls = S.playlists.filter(function (p) { return p.section_id === x.id; });
    lessonsQ().eq("section_id", x.id).eq("published", true).order("sort_order").order("created_at").then(function (r) {
      var list = r.data || [];
      if (!pls.length) { body.appendChild(lessonGrid(list)); return; }
      pls.forEach(function (p) {
        var inP = list.filter(function (l) { return l.playlist_id === p.id; });
        if (inP.length) { body.appendChild(h("h2", { text: "قائمة: " + p.title })); body.appendChild(lessonGrid(inP)); }
      });
      var rest = list.filter(function (l) { return !l.playlist_id; });
      if (rest.length || !list.length) { if (pls.length) body.appendChild(h("h2", { text: "دروس أخرى" })); body.appendChild(lessonGrid(rest)); }
    });
  }
  function pageLesson(id) {
    var root = h("div", null, h("p", { class: "muted", text: "جارٍ التحميل..." })); show(root);
    lessonsQ().eq("id", Number(id)).maybeSingle().then(function (r) {
      var l = r.data; if (!l) return page404();
      var x = sectionById(l.section_id), st = x ? STAGES[x.stage] : null;
      setMeta(l.title, (l.description || "").slice(0, 150));
      var sideBox = h("div", { class: "card side-list" }), player;
      var nav = h("div", { class: "actions" });
      player = h("div", { class: "player" }, h("iframe", { src: "https://www.youtube-nocookie.com/embed/" + l.youtube_id + "?rel=0", title: l.title, allow: "accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen", allowfullscreen: true, loading: "lazy", referrerpolicy: "strict-origin-when-cross-origin" }));
      var main = h("div", null, player, h("h1", { text: l.title }), x ? h("span", { class: "badge", text: x.name }) : null, h("p", { text: l.description || "" }),
        h("p", { class: "muted" }, "لو الفيديو لا يعمل، ", h("a", { target: "_blank", rel: "noopener", href: "https://www.youtube.com/watch?v=" + l.youtube_id, text: "افتحيه على يوتيوب" }), "."), nav);
      root.textContent = "";
      root.appendChild(crumbs([st ? { t: st.name, href: "#/stage/" + x.stage } : { t: "الدروس" }, x ? { t: x.name, href: "#/section/" + x.id } : { t: "" }, { t: l.title }]));
      root.appendChild(h("div", { class: "lesson-layout" }, main, h("aside", null, h("h3", { text: "دروس هذا القسم" }), sideBox)));
      lessonsQ().eq("section_id", l.section_id).eq("published", true).order("sort_order").order("created_at").then(function (q) {
        var list = q.data || [], idx = -1;
        list.forEach(function (it, i) { if (it.id === l.id) idx = i; sideBox.appendChild(h("a", { href: "#/lesson/" + it.id, class: it.id === l.id ? "on" : "", text: (i + 1) + ". " + it.title })); });
        if (idx > 0) nav.appendChild(h("a", { class: "btn btn-ghost", href: "#/lesson/" + list[idx - 1].id, text: "→ الدرس السابق" }));
        if (idx >= 0 && idx < list.length - 1) nav.appendChild(h("a", { class: "btn btn-primary", href: "#/lesson/" + list[idx + 1].id, text: "الدرس التالي ←" }));
      });
    });
  }
  function pageLibrary(params) {
    setMeta("مكتبة الفيديوهات", "ابحثي في كل دروس ميس رضوى حسب المرحلة والصف والقسم.");
    var q = h("input", { type: "search", placeholder: "ابحثي عن درس بالعنوان...", "aria-label": "بحث", value: params.get("q") || "" });
    var stage = h("select", { "aria-label": "المرحلة" }, h("option", { value: "", text: "كل المراحل" }), Object.keys(STAGES).map(function (k) { return h("option", { value: k, text: STAGES[k].name }); }));
    var sec = h("select", { "aria-label": "الصف أو القسم" });
    var out = h("div"), count = h("p", { class: "muted" });
    stage.value = params.get("stage") || "";
    function fillSec() {
      sec.textContent = ""; sec.appendChild(h("option", { value: "", text: "كل الصفوف والأقسام" }));
      S.sections.filter(function (x) { return x.visible && (!stage.value || x.stage === stage.value); }).forEach(function (x) { sec.appendChild(h("option", { value: x.id, text: x.name })); });
    }
    fillSec(); sec.value = params.get("section") || "";
    var timer;
    function run() {
      var query = lessonsQ().eq("published", true).order("created_at", { ascending: false }).limit(60);
      var term = q.value.trim().replace(/[%,()*]/g, " ");
      if (term) query = query.ilike("title", "%" + term + "%");
      if (sec.value) query = query.eq("section_id", Number(sec.value));
      else if (stage.value) { var ids = S.sections.filter(function (x) { return x.stage === stage.value; }).map(function (x) { return x.id; }); query = query.in("section_id", ids.length ? ids : [-1]); }
      query.then(function (r) { out.textContent = ""; var list = r.data || []; count.textContent = list.length + " درس"; out.appendChild(lessonGrid(list, "لا توجد نتائج مطابقة.")); });
    }
    q.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(run, 250); });
    stage.addEventListener("change", function () { fillSec(); run(); });
    sec.addEventListener("change", run);
    show(h("div", null, crumbs([{ t: "مكتبة الفيديوهات" }]), h("h1", { text: "مكتبة الفيديوهات" }), h("div", { class: "filters" }, q, stage, sec), count, out));
    run();
  }
  function pageContact() {
    var s = S.settings; setMeta("تواصل معي", "طرق التواصل مع ميس رضوى.");
    var items = [];
    if (s.phone) items.push(h("p", null, "📞 الهاتف: ", h("a", { class: "ltr", href: telLink(s.phone), text: s.phone })));
    if (waLink(s.whatsapp)) items.push(h("p", null, "💬 ", h("a", { target: "_blank", rel: "noopener", href: waLink(s.whatsapp), text: "راسليني على واتساب" })));
    if (s.email) items.push(h("p", null, "✉️ ", h("a", { class: "ltr", href: "mailto:" + s.email, text: s.email })));
    show(h("div", null, crumbs([{ t: "تواصل معي" }]), h("h1", { text: "تواصل معي" }), h("div", { class: "panel" }, h("p", { text: "يسعدني تواصلكم لأي استفسار عن الدروس." }), items.length ? items : h("p", { class: "muted", text: "سيتم إضافة بيانات التواصل قريبًا." }), contactBox())));
  }
  function page404() { setMeta("غير موجود"); show(h("div", { class: "empty" }, h("h1", { text: "الصفحة غير موجودة" }), h("a", { class: "btn btn-primary", href: "#/", text: "العودة للرئيسية" }))); }

  // ---------- admin ----------
  function pageAdmin(tab) {
    setMeta("لوحة التحكم");
    if (!S.session) return adminLogin();
    if (!S.isAdmin) { return show(h("div", { class: "panel" }, note("err", "هذا الحساب غير مصرح له بالدخول للوحة التحكم."), h("button", { class: "btn btn-ghost", text: "تسجيل الخروج", onclick: logout }))); }
    var tabs = [["dash", "الإحصائيات"], ["lessons", "الدروس"], ["sections", "الأقسام والصفوف"], ["playlists", "القوائم"], ["profile", "الملف الشخصي والتواصل"], ["home", "محتوى الرئيسية"], ["backup", "نسخة احتياطية"]];
    tab = tab || "dash";
    var body = h("div");
    show(h("div", null, h("h1", { text: "لوحة التحكم" }), h("div", { class: "tabs", role: "tablist" }, tabs.map(function (t) { return h("button", { class: t[0] === tab ? "on" : "", role: "tab", text: t[1], onclick: function () { location.hash = "#/admin/" + t[0]; } }); }), h("button", { class: "btn-sm", style: "margin-inline-start:auto;border:1px solid #b3261e;color:#b3261e;background:#fff;border-radius:10px;cursor:pointer", text: "تسجيل الخروج", onclick: logout })), body));
    ({ dash: adminDash, lessons: adminLessons, sections: adminSections, playlists: adminPlaylists, profile: adminProfile, home: adminHome, backup: adminBackup }[tab] || adminDash)(body);
  }
  function logout() { sb.auth.signOut().then(function () { S.session = null; S.isAdmin = false; location.hash = "#/"; route(); }); }
  function adminLogin() {
    var email = h("input", { type: "email", autocomplete: "username", class: "ltr", required: true }), pw = h("input", { type: "password", autocomplete: "current-password", class: "ltr", required: true }), msg = h("div");
    var form = h("form", { class: "panel", style: "max-width:420px;margin:30px auto", onsubmit: function (e) {
      e.preventDefault(); msg.textContent = "";
      sb.auth.signInWithPassword({ email: email.value.trim(), password: pw.value }).then(function (r) {
        if (r.error) { msg.appendChild(note("err", "بيانات الدخول غير صحيحة.")); return; }
        return checkSession().then(function () { pageAdmin("dash"); });
      });
    } }, h("h1", { text: "دخول المشرفة" }), h("label", { text: "البريد الإلكتروني" }), email, h("label", { text: "كلمة المرور" }), pw, msg, h("p", null, h("button", { class: "btn btn-primary", type: "submit", text: "دخول" })));
    show(form);
  }
  function checkSession() {
    return sb.auth.getSession().then(function (r) {
      S.session = r.data.session; S.isAdmin = false;
      if (!S.session) return;
      return sb.from("admins").select("user_id").eq("user_id", S.session.user.id).maybeSingle().then(function (a) { S.isAdmin = !!a.data; });
    });
  }
  function dbMsg(box, r, okText) { box.textContent = ""; box.appendChild(r.error ? note("err", "حدث خطأ: " + r.error.message) : note("ok", okText || "تم الحفظ.")); return !r.error; }

  function adminDash(body) {
    body.appendChild(h("p", { class: "muted", text: "جارٍ التحميل..." }));
    Promise.all([
      sb.from("lessons").select("id", { count: "exact", head: true }).eq("published", true),
      sb.from("lessons").select("id", { count: "exact", head: true }),
      sb.from("page_views").select("*").order("day", { ascending: false }).limit(2000)
    ]).then(function (r) {
      var views = r[2].data || [], total = 0, today = 0, week = 0, byPath = {}, now = new Date(), d7 = new Date(now.getTime() - 7 * 864e5).toISOString().slice(0, 10), t = now.toISOString().slice(0, 10);
      views.forEach(function (v) { total += v.views; if (v.day === t) today += v.views; if (v.day >= d7) week += v.views; byPath[v.path] = (byPath[v.path] || 0) + v.views; });
      var top = Object.keys(byPath).sort(function (a, b) { return byPath[b] - byPath[a]; }).slice(0, 8);
      body.textContent = "";
      body.appendChild(h("div", { class: "stats" }, [["الدروس المنشورة", r[0].count || 0], ["كل الدروس", r[1].count || 0], ["زيارات اليوم", today], ["آخر 7 أيام", week], ["إجمالي الزيارات", total]].map(function (x) { return h("div", { class: "panel" }, h("div", { class: "muted", text: x[0] }), h("div", { class: "stat", text: String(x[1]) })); })));
      body.appendChild(h("div", { class: "panel" }, h("h3", { text: "أكثر الصفحات زيارة" }), top.length ? top.map(function (p) { return h("div", { class: "row" }, h("span", { class: "grow ltr", text: p }), h("b", { text: String(byPath[p]) })); }) : h("p", { class: "muted", text: "لا توجد زيارات مسجلة بعد." })));
    });
  }

  function secOptions(sel, current) {
    ["foundation", "primary", "prep"].forEach(function (k) {
      var g = h("optgroup", { label: STAGES[k].name });
      S.sections.filter(function (x) { return x.stage === k; }).forEach(function (x) { g.appendChild(h("option", { value: x.id, text: x.name })); });
      sel.appendChild(g);
    });
    if (current) sel.value = current;
  }
  function uploadImage(file, folder) {
    if (!file) return Promise.resolve(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return Promise.reject(new Error("الملف لازم يكون صورة JPG أو PNG أو WEBP."));
    if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error("حجم الصورة أكبر من 5 ميجا."));
    var ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    var path = folder + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
    return sb.storage.from("site").upload(path, file, { contentType: file.type, upsert: false }).then(function (r) {
      if (r.error) throw r.error;
      return sb.storage.from("site").getPublicUrl(path).data.publicUrl;
    });
  }

  function adminLessons(body) {
    var msg = h("div"), listBox = h("div"), editing = null;
    var url = h("input", { class: "ltr", placeholder: "https://www.youtube.com/watch?v=...", required: true }), title = h("input", { required: true, maxlength: 150 }), desc = h("textarea"), sec = h("select", { required: true }), pl = h("select"), pub = h("input", { type: "checkbox", checked: true, style: "width:auto" }), feat = h("input", { type: "checkbox", style: "width:auto" }), thumb = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp" }), prev = h("div", { class: "muted" });
    secOptions(sec);
    function fillPl() { pl.textContent = ""; pl.appendChild(h("option", { value: "", text: "بدون قائمة" })); S.playlists.filter(function (p) { return String(p.section_id) === sec.value; }).forEach(function (p) { pl.appendChild(h("option", { value: p.id, text: p.title })); }); }
    fillPl(); sec.addEventListener("change", fillPl);
    url.addEventListener("input", function () { var id = ytId(url.value); prev.textContent = id ? "تم التعرف على الفيديو: " + id : (url.value ? "الرابط غير صحيح" : ""); });
    var saveBtn = h("button", { class: "btn btn-primary", type: "submit", text: "حفظ الدرس" });
    var form = h("form", { class: "panel", onsubmit: function (e) {
      e.preventDefault(); msg.textContent = "";
      var id = ytId(url.value); if (!id) { msg.appendChild(note("err", "رابط يوتيوب غير صحيح.")); return; }
      saveBtn.disabled = true;
      uploadImage(thumb.files[0], "thumbs").then(function (thumbUrl) {
        var rec = { title: title.value.trim(), description: desc.value.trim(), youtube_id: id, youtube_url: url.value.trim(), section_id: Number(sec.value), playlist_id: pl.value ? Number(pl.value) : null, published: pub.checked, featured: feat.checked };
        if (thumbUrl) rec.thumbnail_url = thumbUrl;
        if (editing) return sb.from("lessons").update(rec).eq("id", editing.id);
        return sb.from("lessons").select("sort_order").eq("section_id", rec.section_id).order("sort_order", { ascending: false }).limit(1).then(function (m) { rec.sort_order = m.data && m.data.length ? m.data[0].sort_order + 1 : 1; return sb.from("lessons").insert(rec); });
      }).then(function (r) { if (dbMsg(msg, r, editing ? "تم تعديل الدرس." : "تمت إضافة الدرس.")) { reset(); loadList(); } }).catch(function (err) { msg.appendChild(note("err", err.message)); }).then(function () { saveBtn.disabled = false; });
    } },
      h("h3", { id: "form-title", text: "إضافة درس جديد" }),
      h("label", { text: "رابط فيديو يوتيوب" }), url, prev,
      h("div", { class: "form-grid" }, h("div", null, h("label", { text: "عنوان الدرس" }), title), h("div", null, h("label", { text: "القسم / الصف" }), sec), h("div", null, h("label", { text: "القائمة (اختياري)" }), pl), h("div", null, h("label", { text: "صورة مصغرة مخصصة (اختياري)" }), thumb)),
      h("label", { text: "وصف الدرس" }), desc,
      h("label", null, pub, " منشور (يظهر للزوار)"), h("label", null, feat, " درس مميز في الرئيسية"),
      msg, h("div", { class: "actions" }, saveBtn, h("button", { class: "btn btn-ghost", type: "button", text: "إلغاء التعديل", onclick: reset })),
      h("p", { class: "muted", text: "ملاحظة: الفيديو نفسه يظل على يوتيوب. الأفضل أن يكون «غير مدرج» (Unlisted). أنتِ من يغير خصوصية الفيديو من يوتيوب، الموقع لا يغيرها." }));
    function reset() { editing = null; form.reset(); pub.checked = true; prev.textContent = ""; fillPl(); form.querySelector("#form-title").textContent = "إضافة درس جديد"; }
    function edit(l) {
      editing = l; url.value = l.youtube_url || ("https://www.youtube.com/watch?v=" + l.youtube_id); title.value = l.title; desc.value = l.description || ""; sec.value = l.section_id; fillPl(); pl.value = l.playlist_id || ""; pub.checked = l.published; feat.checked = l.featured;
      prev.textContent = "تم التعرف على الفيديو: " + l.youtube_id; form.querySelector("#form-title").textContent = "تعديل: " + l.title; window.scrollTo(0, 0);
    }
    var fSec = h("select", { "aria-label": "فلتر القسم" }, h("option", { value: "", text: "كل الأقسام" })); secOptions(fSec); fSec.value = "";
    fSec.addEventListener("change", loadList);
    function move(list, i, dir) {
      var a = list[i], b = list[i + dir]; if (!b) return;
      var sa = a.sort_order, sbv = b.sort_order; if (sa === sbv) sbv = sa + dir;
      Promise.all([sb.from("lessons").update({ sort_order: sbv }).eq("id", a.id), sb.from("lessons").update({ sort_order: sa }).eq("id", b.id)]).then(loadList);
    }
    function loadList() {
      var q = sb.from("lessons").select("*").order("section_id").order("sort_order").order("created_at");
      if (fSec.value) q = q.eq("section_id", Number(fSec.value));
      q.then(function (r) {
        var list = r.data || []; listBox.textContent = "";
        if (!list.length) listBox.appendChild(h("div", { class: "empty", text: "لا توجد دروس بعد." }));
        list.forEach(function (l, i) {
          var x = sectionById(l.section_id);
          listBox.appendChild(h("div", { class: "row" },
            h("div", { class: "thumb", style: "width:96px;border-radius:8px;background-image:url('" + thumbOf(l).replace(/'/g, "%27") + "')" }),
            h("div", { class: "grow" }, h("b", { text: l.title }), h("div", { class: "muted", text: (x ? x.name : "") + (l.published ? "" : " · مخفي") + (l.featured ? " · مميز" : "") })),
            fSec.value ? [h("button", { class: "btn btn-ghost btn-sm", title: "تقديم", text: "↑", onclick: function () { move(list, i, -1); } }), h("button", { class: "btn btn-ghost btn-sm", title: "تأخير", text: "↓", onclick: function () { move(list, i, 1); } })] : null,
            h("button", { class: "btn btn-ghost btn-sm", text: l.published ? "إخفاء" : "نشر", onclick: function () { sb.from("lessons").update({ published: !l.published }).eq("id", l.id).then(loadList); } }),
            h("button", { class: "btn btn-gold btn-sm", text: "تعديل", onclick: function () { edit(l); } }),
            h("button", { class: "btn btn-danger btn-sm", text: "حذف", onclick: function () { if (confirm("حذف الدرس «" + l.title + "» نهائيًا من الموقع؟ (الفيديو على يوتيوب لن يُحذف)")) sb.from("lessons").delete().eq("id", l.id).then(loadList); } })));
        });
      });
    }
    body.appendChild(form);
    body.appendChild(h("div", { class: "panel" }, h("h3", { text: "كل الدروس" }), h("p", { class: "muted", text: "اختاري قسمًا لتظهر أزرار الترتيب ↑ ↓." }), fSec, listBox));
    loadList();
  }

  function adminSections(body) {
    var msg = h("div"), box = h("div");
    var stage = h("select", null, Object.keys(STAGES).map(function (k) { return h("option", { value: k, text: STAGES[k].name }); })), name = h("input", { required: true, maxlength: 100 });
    body.appendChild(h("form", { class: "panel", onsubmit: function (e) {
      e.preventDefault();
      var n = S.sections.filter(function (x) { return x.stage === stage.value; }).length + 1;
      sb.from("sections").insert({ stage: stage.value, name: name.value.trim(), sort_order: n }).then(function (r) { if (dbMsg(msg, r, "تمت إضافة القسم.")) { name.value = ""; refresh(); } });
    } }, h("h3", { text: "إضافة قسم أو صف" }), h("div", { class: "form-grid" }, h("div", null, h("label", { text: "المرحلة" }), stage), h("div", null, h("label", { text: "الاسم" }), name)), msg, h("p", null, h("button", { class: "btn btn-primary", type: "submit", text: "إضافة" }))));
    body.appendChild(h("div", { class: "panel" }, h("h3", { text: "الأقسام الحالية" }), box));
    function refresh() { loadBase().then(draw); }
    function draw() {
      box.textContent = "";
      Object.keys(STAGES).forEach(function (k) {
        box.appendChild(h("h3", { text: STAGES[k].name }));
        S.sections.filter(function (x) { return x.stage === k; }).forEach(function (x) {
          var inp = h("input", { value: x.name, "aria-label": "اسم القسم" });
          box.appendChild(h("div", { class: "row" }, h("div", { class: "grow" }, inp),
            h("button", { class: "btn btn-gold btn-sm", text: "حفظ الاسم", onclick: function () { sb.from("sections").update({ name: inp.value.trim() }).eq("id", x.id).then(function (r) { if (dbMsg(msg, r)) refresh(); }); } }),
            h("button", { class: "btn btn-ghost btn-sm", text: x.visible ? "إخفاء" : "إظهار", onclick: function () { sb.from("sections").update({ visible: !x.visible }).eq("id", x.id).then(refresh); } }),
            h("button", { class: "btn btn-danger btn-sm", text: "حذف", onclick: function () { if (confirm("حذف «" + x.name + "» سيحذف كل الدروس داخله من الموقع. متأكدة؟")) sb.from("sections").delete().eq("id", x.id).then(function (r) { if (dbMsg(msg, r, "تم الحذف.")) refresh(); }); } })));
        });
      });
    }
    draw();
  }

  function adminPlaylists(body) {
    var msg = h("div"), box = h("div"), sec = h("select"), title = h("input", { required: true, maxlength: 100 });
    secOptions(sec);
    body.appendChild(h("form", { class: "panel", onsubmit: function (e) {
      e.preventDefault();
      var n = S.playlists.filter(function (p) { return String(p.section_id) === sec.value; }).length + 1;
      sb.from("playlists").insert({ section_id: Number(sec.value), title: title.value.trim(), sort_order: n }).then(function (r) { if (dbMsg(msg, r, "تمت إضافة القائمة.")) { title.value = ""; loadBase().then(draw); } });
    } }, h("h3", { text: "إضافة قائمة تشغيل" }), h("div", { class: "form-grid" }, h("div", null, h("label", { text: "القسم" }), sec), h("div", null, h("label", { text: "اسم القائمة" }), title)), msg, h("p", null, h("button", { class: "btn btn-primary", type: "submit", text: "إضافة" })), h("p", { class: "muted", text: "بعد إنشاء القائمة اختاريها من نموذج الدرس." })));
    body.appendChild(h("div", { class: "panel" }, h("h3", { text: "القوائم الحالية" }), box));
    function draw() {
      box.textContent = "";
      if (!S.playlists.length) box.appendChild(h("p", { class: "muted", text: "لا توجد قوائم." }));
      S.playlists.forEach(function (p) {
        var x = sectionById(p.section_id), inp = h("input", { value: p.title });
        box.appendChild(h("div", { class: "row" }, h("span", { class: "badge", text: x ? x.name : "" }), h("div", { class: "grow" }, inp),
          h("button", { class: "btn btn-gold btn-sm", text: "حفظ", onclick: function () { sb.from("playlists").update({ title: inp.value.trim() }).eq("id", p.id).then(function (r) { if (dbMsg(msg, r)) loadBase().then(draw); }); } }),
          h("button", { class: "btn btn-danger btn-sm", text: "حذف", onclick: function () { if (confirm("حذف القائمة؟ الدروس ستبقى بدون قائمة.")) sb.from("playlists").delete().eq("id", p.id).then(function () { loadBase().then(draw); }); } })));
      });
    }
    draw();
  }

  function settingsForm(body, fields, extra) {
    var msg = h("div"), inputs = {}, s = S.settings;
    var form = h("form", { class: "panel", onsubmit: function (e) {
      e.preventDefault(); msg.textContent = "";
      var rec = {}; fields.forEach(function (f) { rec[f.k] = inputs[f.k].value.trim(); });
      var file = extra && extra.file && extra.file.files[0];
      (file ? uploadImage(file, "profile").then(function (u) { rec.photo_url = u; }) : Promise.resolve()).then(function () { return sb.from("site_settings").update(rec).eq("id", 1); })
        .then(function (r) { if (dbMsg(msg, r, "تم الحفظ.")) loadBase(); }).catch(function (err) { msg.appendChild(note("err", err.message)); });
    } });
    fields.forEach(function (f) {
      var el = f.area ? h("textarea") : h("input", { class: f.ltr ? "ltr" : "", type: "text" }); el.value = s[f.k] || ""; inputs[f.k] = el;
      form.appendChild(h("label", { text: f.l })); form.appendChild(el); if (f.hint) form.appendChild(h("div", { class: "muted", text: f.hint }));
    });
    if (extra && extra.file) { form.appendChild(h("label", { text: "الصورة الشخصية (JPG/PNG/WEBP حتى 5 ميجا)" })); form.appendChild(extra.file); if (safeUrl(s.photo_url)) form.appendChild(h("img", { src: s.photo_url, alt: "الصورة الحالية", style: "width:90px;height:90px;border-radius:50%;object-fit:cover;margin-top:8px" })); }
    form.appendChild(msg); form.appendChild(h("p", null, h("button", { class: "btn btn-primary", type: "submit", text: "حفظ" })));
    body.appendChild(form);
  }
  function adminProfile(body) {
    settingsForm(body, [
      { k: "teacher_name", l: "الاسم" }, { k: "teacher_title", l: "المسمى الوظيفي" }, { k: "intro", l: "مقدمة قصيرة عن أسلوبي في التدريس", area: true }, { k: "about", l: "صفحة «من أنا؟»", area: true },
      { k: "phone", l: "رقم الهاتف", ltr: true, hint: "يظهر للزوار عند الضغط على «اعرضي رقم الهاتف». اتركيه فارغًا لو لا تريدين عرضه." },
      { k: "whatsapp", l: "رقم واتساب", ltr: true, hint: "اكتبيه بالصيغة الدولية أو المحلية، مثال 01XXXXXXXXX. الموقع يبني رابط واتساب تلقائيًا." },
      { k: "email", l: "البريد الإلكتروني (اختياري)", ltr: true }
    ], { file: h("input", { type: "file", accept: "image/jpeg,image/png,image/webp" }) });
  }
  function adminHome(body) {
    settingsForm(body, [{ k: "hero_title", l: "عنوان الصفحة الرئيسية" }, { k: "hero_text", l: "نص الترحيب", area: true }, { k: "footer_text", l: "نص أسفل الموقع" }]);
  }
  function adminBackup(body) {
    var msg = h("div");
    body.appendChild(h("div", { class: "panel" }, h("h3", { text: "نسخة احتياطية" }), h("p", { text: "اضغطي الزر لتنزيل ملف يحتوي كل الأقسام والقوائم والدروس وإعدادات الموقع. احتفظي به في مكان آمن، وكرري ذلك مرة كل شهر أو بعد إضافة دروس كثيرة." }),
      h("button", { class: "btn btn-primary", text: "تنزيل نسخة احتياطية (JSON)", onclick: function () {
        Promise.all([sb.from("site_settings").select("*"), sb.from("sections").select("*"), sb.from("playlists").select("*"), sb.from("lessons").select("*")]).then(function (r) {
          var data = { exported_at: new Date().toISOString(), site_settings: r[0].data, sections: r[1].data, playlists: r[2].data, lessons: r[3].data };
          var a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), download: "miss-radwa-backup-" + new Date().toISOString().slice(0, 10) + ".json" });
          document.body.appendChild(a); a.click(); a.remove(); msg.textContent = ""; msg.appendChild(note("ok", "تم تنزيل النسخة."));
        });
      } }), msg,
      h("p", { class: "muted", text: "الاستعادة: تتم من خلال المطور/المساعد باستخدام هذا الملف، ولا تحتاجين لأي برمجة." })));
  }

  // ---------- router ----------
  function setActive(key) {
    document.querySelectorAll("#nav a").forEach(function (a) { a.classList.toggle("on", a.getAttribute("data-r") === key); });
    document.getElementById("nav").classList.remove("open");
    document.getElementById("burger").setAttribute("aria-expanded", "false");
  }
  function route() {
    var raw = (location.hash || "#/").slice(1), qi = raw.indexOf("?"), path = qi >= 0 ? raw.slice(0, qi) : raw, params = new URLSearchParams(qi >= 0 ? raw.slice(qi + 1) : "");
    var p = path.split("/").filter(Boolean);
    var key = p[0] || "home";
    setActive(key === "stage" ? p[1] : key);
    if (key !== "admin") { try { sb.rpc("track_view", { p_path: "/" + p.slice(0, 2).join("/") }).then(function () {}, function () {}); } catch (e) {} }
    var go = function () {
      if (key === "home") return pageHome();
      if (key === "about") return pageAbout();
      if (key === "stage") return pageStage(p[1]);
      if (key === "section") return pageSection(p[1]);
      if (key === "lesson") return pageLesson(p[1]);
      if (key === "library") return pageLibrary(params);
      if (key === "contact") return pageContact();
      if (key === "admin") return checkSession().then(function () { pageAdmin(p[1]); });
      page404();
    };
    if (!S.settings) { loadBase().then(go).catch(function (e) { show(note("err", "تعذر تحميل الموقع حاليًا. حاولي مرة أخرى بعد قليل.")); console.error(e); }); } else go();
  }
  document.getElementById("burger").addEventListener("click", function () { var n = document.getElementById("nav"); var o = n.classList.toggle("open"); this.setAttribute("aria-expanded", o ? "true" : "false"); });
  window.addEventListener("hashchange", route);
  route();
})();
