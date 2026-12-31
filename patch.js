(function () {
  if (window.__catLivePatchV2) return;
  window.__catLivePatch = true;
  window.__catLivePatchV2 = true;

  var EM_MIN = "https://push2.eastmoney.com/api/qt/stock/fflow/kline/get?lmt=0&klt=1&fields1=f1,f2,f3,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57&ut=b2884a393a59ad64002292a3e90d46a5&secid=";
  var EM_DAY = "https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get?lmt=0&klt=101&fields1=f1,f2,f3,f7&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64,f65&ut=b2884a393a59ad64002292a3e90d46a5&secid=";
  var EM = window.__emFlow = {
    ready: false,
    stale: false,
    polling: false,
    date: "",
    updated: "",
    points: [],
    dailyRows: [],
    daily: { dates: [], fullDates: [], xl: [], big: [], mid: [], small: [], main: [] },
    histRows: [],
    histAt: 0,
    counts: null,
    countsAt: 0,
    lastOk: 0
  };

  function toMin(t) {
    var a = String(t || "").split(":");
    var h = parseInt(a[0], 10), m = parseInt(a[1], 10);
    if (!isFinite(h)) return NaN;
    return h * 60 + (isFinite(m) ? m : 0);
  }

  function r4(v) { return Math.round((+v || 0) * 10000) / 10000; }

  function basePoint() {
    var pts = (typeof livePts === "function") ? livePts() : [];
    if (pts.length < 2) return null;
    var lt = toMin(pts[pts.length - 1].t);
    if (!isFinite(lt)) return null;
    for (var i = pts.length - 2; i >= 0; i--) {
      if (toMin(pts[i].t) <= lt - 5) return pts[i];
    }
    return null;
  }

  function pval(p, key) {
    if (!p) return null;
    var v = (key === "main") ? ((p.xl || 0) + (p.big || 0)) : p[key];
    return (v === null || v === undefined || isNaN(v)) ? null : +v;
  }

  function delta5(key) {
    var pts = (typeof livePts === "function") ? livePts() : [];
    var base = basePoint();
    if (pts.length < 2 || !base) return null;
    var a = pval(pts[pts.length - 1], key), b = pval(base, key);
    return (a === null || b === null) ? null : a - b;
  }

  function deltaText() {
    var pts = (typeof livePts === "function") ? livePts() : [];
    if (pts.length < 2) {
      return EM.ready ? "较 5 分钟前" : "等待实时数据";
    }
    var base = basePoint();
    if (!base) return "较 5 分钟前";
    var gap = toMin(pts[pts.length - 1].t) - toMin(base.t);
    if (gap === 5) return "较 5 分钟前";
    return "较 " + String(base.t).slice(0, 5) + "（" + gap + " 分钟前）";
  }

  function latestLive(key) {
    var pts = (typeof livePts === "function") ? livePts() : [];
    if (!pts.length) return null;
    return pval(pts[pts.length - 1], key);
  }

  function liveSeries(key) {
    var out = [];
    var pts = (typeof livePts === "function") ? livePts() : [];
    pts.forEach(function (p) {
      var v = pval(p, key);
      if (v !== null) out.push(v);
    });
    return out;
  }

  function asOf() {
    var pts = (typeof livePts === "function") ? livePts() : [];
    return pts.length ? String(pts[pts.length - 1].t || "").slice(0, 5) : "";
  }

  function fetchJson(url) {
    return fetch(url + "&_=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) {
      if (!j || !j.data || !Array.isArray(j.data.klines) || !j.data.klines.length) throw new Error("empty klines");
      return j.data.klines;
    });
  }

  function parseMinRows(rows) {
    var map = {};
    rows.forEach(function (line) {
      var a = String(line).split(",");
      if (a.length < 6) return;
      var dt = a[0].split(" ");
      var t = String(dt[1] || "").slice(0, 5);
      if (!t) return;
      map[t] = {
        date: dt[0],
        main: (+a[1] || 0) / 1e8,
        small: (+a[2] || 0) / 1e8,
        mid: (+a[3] || 0) / 1e8,
        big: (+a[4] || 0) / 1e8,
        xl: (+a[5] || 0) / 1e8
      };
    });
    return map;
  }

  function mergeMinute(shRows, szRows) {
    var sh = parseMinRows(shRows), sz = parseMinRows(szRows);
    var times = {};
    Object.keys(sh).forEach(function (t) { times[t] = 1; });
    Object.keys(sz).forEach(function (t) { times[t] = 1; });
    return Object.keys(times).sort().map(function (t) {
      var a = sh[t] || {}, b = sz[t] || {};
      var xl = (a.xl || 0) + (b.xl || 0);
      var big = (a.big || 0) + (b.big || 0);
      var mid = (a.mid || 0) + (b.mid || 0);
      var small = (a.small || 0) + (b.small || 0);
      return {
        t: t,
        date: a.date || b.date || "",
        xl: r4(xl),
        big: r4(big),
        mid: r4(mid),
        small: r4(small),
        main: r4(xl + big),
        amount: 0
      };
    });
  }

  function parseDayRows(rows) {
    var map = {};
    rows.forEach(function (line) {
      var a = String(line).split(",");
      if (a.length < 6) return;
      var date = a[0];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
      map[date] = {
        main: (+a[1] || 0) / 1e8,
        small: (+a[2] || 0) / 1e8,
        mid: (+a[3] || 0) / 1e8,
        big: (+a[4] || 0) / 1e8,
        xl: (+a[5] || 0) / 1e8
      };
    });
    return map;
  }

  function mergeDaily(shRows, szRows) {
    var sh = parseDayRows(shRows), sz = parseDayRows(szRows);
    return Object.keys(sh).filter(function (d) { return !!sz[d]; }).sort().map(function (d) {
      var a = sh[d], b = sz[d];
      var xl = a.xl + b.xl, big = a.big + b.big, mid = a.mid + b.mid, small = a.small + b.small;
      return { date: d, xl: r4(xl), big: r4(big), mid: r4(mid), small: r4(small), main: r4(xl + big) };
    });
  }

  async function refreshCounts() {
    if (EM.counts && Date.now() - EM.countsAt < 25000) return;
    try {
      var r = await fetch(FLOW_API + "?t=" + Date.now(), { cache: "no-store" });
      var j = await r.json();
      if (j && j.counts && j.counts.in != null) {
        EM.counts = j.counts;
        EM.countsAt = Date.now();
      }
    } catch (e) { }
  }

  async function loadEm(forceHist) {
    var now = Date.now();
    var needHist = forceHist || !EM.histRows.length || (now - EM.histAt > 300000);
    var reqs = [
      fetchJson(EM_MIN + "1.000001"),
      fetchJson(EM_MIN + "0.399106")
    ];
    if (needHist) {
      reqs.push(fetchJson(EM_DAY + "1.000001"));
      reqs.push(fetchJson(EM_DAY + "0.399106"));
    }
    var res = await Promise.all(reqs);
    if (needHist) {
      EM.histRows = mergeDaily(res[2], res[3]);
      EM.histAt = now;
    }
    var pts = mergeMinute(res[0], res[1]);
    if (!pts.length) throw new Error("empty points");
    var last = pts[pts.length - 1];
    if (!last.date) throw new Error("no date");
    var rows = EM.histRows.filter(function (r) { return r.date !== last.date; });
    rows.push({ date: last.date, xl: last.xl, big: last.big, mid: last.mid, small: last.small, main: last.main });
    rows.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    EM.dailyRows = rows.slice(-30);
    EM.points = pts;
    EM.date = last.date;
    EM.updated = last.t;
    EM.ready = true;
    EM.stale = false;
    EM.lastOk = now;
    var d20 = rows.slice(-20);
    EM.daily = {
      dates: d20.map(function (r) { return r.date.slice(5); }),
      fullDates: d20.map(function (r) { return r.date; }),
      xl: d20.map(function (r) { return r.xl; }),
      big: d20.map(function (r) { return r.big; }),
      mid: d20.map(function (r) { return r.mid; }),
      small: d20.map(function (r) { return r.small; }),
      main: d20.map(function (r) { return r.main; })
    };
  }

  window.drawCatSpark = function (cv, arr, color) {
    var c = setupCanvas(cv, 46);
    var ctx = c.ctx, w = c.w, h = c.h;
    ctx.clearRect(0, 0, w, h);
    var vals = Array.isArray(arr) ? arr.filter(function (v) { return v !== null && v !== undefined && !isNaN(v); }) : [];
    if (!vals.length) {
      ctx.strokeStyle = "rgba(255,255,255,.10)";
      ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.textAlign = "center";
      ctx.fillStyle = "#8b978f";
      ctx.font = "10px sans-serif";
      ctx.fillText(EM.ready ? "等待实时" : "加载中…", w / 2, h / 2 + 3);
      return;
    }
    var lo = Math.min.apply(null, [0].concat(vals));
    var hi = Math.max.apply(null, [0].concat(vals));
    var span = hi - lo || 1;
    var n = vals.length;
    var x = function (i) { return n === 1 ? w - 3 : 2 + i / (n - 1) * (w - 4); };
    var y = function (v) { return h - 4 - (v - lo) / span * (h - 8); };
    var zero = y(0);

    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(0, zero); ctx.lineTo(w, zero); ctx.stroke();
    ctx.setLineDash([]);

    if (n > 1) {
      ctx.beginPath();
      ctx.moveTo(x(0), zero);
      vals.forEach(function (v, i) { ctx.lineTo(x(i), y(v)); });
      ctx.lineTo(x(n - 1), zero);
      ctx.closePath();
      ctx.fillStyle = color + "22";
      ctx.fill();

      ctx.beginPath();
      vals.forEach(function (v, i) { if (i) ctx.lineTo(x(i), y(v)); else ctx.moveTo(x(i), y(v)); });
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.lineJoin = "round";
      ctx.stroke();
    }

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x(n - 1), y(vals[n - 1]), 2.4, 0, Math.PI * 2);
    ctx.fill();
  };

  window.renderFlowLegend = function () {
    var box = $("#flowLegend");
    if (!box) return;
    box.innerHTML = FLOW_SERIES.map(function (s) {
      var last = latestLive(s.key);
      var has = last !== null && last !== undefined;
      return '<button class="lg-btn" data-key="' + s.key + '" aria-pressed="' + flowVisible[s.key] + '">' +
        '<i style="background:' + s.color + '"></i>' + s.name +
        '<b class="' + (has ? cls(last) : "") + '">' + (has ? sgn(last) : "—") + '</b>' +
        '</button>';
    }).join("");
    box.querySelectorAll(".lg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        flowVisible[btn.dataset.key] = !flowVisible[btn.dataset.key];
        renderFlowLegend();
        drawFlowTrend();
      });
    });
  };

  window.renderCatCards = function () {
    var cards = FLOW_CATS.map(function (c) { return { key: c.key, name: c.name, color: c.color }; });
    var todayStr = new Date().toLocaleDateString("sv-SE");
    var liveDate = EM.date || "";
    var liveIsToday = liveDate === todayStr;
    var stamp = asOf();
    var carry = EM.ready ? Math.min(20, cardRange()) : 0;

    $("#catGrid").innerHTML = cards.map(function (c) {
      var arr = (EM.ready && Array.isArray(EM.daily[c.key])) ? EM.daily[c.key].slice(-carry) : [];
      var sum = arr.reduce(function (s, v) { return s + v; }, 0);
      var last = EM.ready ? latestLive(c.key) : null;
      var has = last !== null;
      var d5 = delta5(c.key);
      var d5html = d5 === null
        ? '<span style="color:var(--faint)">—</span>'
        : '<b class="' + cls(d5) + '">' + sgn(d5) + '</b>';
      var sub;
      if (!EM.ready) sub = "实时数据加载中…";
      else if (has) sub = liveIsToday ? ("今日实时 " + stamp) : ((liveDate ? liveDate.slice(5) : "") + " 累计 " + stamp).trim();
      else sub = "今日实时待接通";
      var valHtml = has
        ? sgn(last) + '<small style="font-size:10px;color:var(--faint);font-weight:400"> 亿</small>'
        : '—<small style="font-size:10px;color:var(--faint);font-weight:400"> 亿</small>';
      var cumHtml = EM.ready
        ? '<div class="s" style="white-space:nowrap;font-size:8.5px;letter-spacing:-.1px">' + cardRange() + '日累计(含今日) ' + sgn(sum) + '亿</div>'
        : '<div class="s">多日累计加载中…</div>';
      return '<div class="cat-card">' +
        '<div class="h"><span>' + c.name + '</span><i style="background:' + c.color + '"></i></div>' +
        '<div class="v ' + (has ? cls(last) : "") + '">' + valHtml + '</div>' +
        '<div class="s">' + sub + '</div>' +
        '<div class="s">' + deltaText() + ' ' + d5html + '</div>' +
        cumHtml +
        '<canvas data-cat="' + c.key + '" aria-label="' + c.name + '今日实时累计净额曲线"></canvas>' +
        '</div>';
    }).join("");

    $("#catGrid").querySelectorAll("canvas").forEach(function (cv) {
      var key = cv.dataset.cat;
      var color = (FLOW_CATS.find(function (c) { return c.key === key; }) || FLOW_CATS[0]).color;
      window.drawCatSpark(cv, EM.ready ? liveSeries(key) : [], color);
    });

    if (isM5()) {
      $("#flowRangeLabel").textContent = !EM.ready ? "实时数据加载中…"
        : ((liveDate && liveDate !== todayStr)
          ? (liveDate.slice(5) + " 收盘快照")
          : (flowApiOk ? "今日 5 分钟档 · 09:30–15:00 · 实时" : "今日 5 分钟档 · 09:30–15:00"));
    } else {
      $("#flowRangeLabel").textContent = EM.ready ? (cardRange() + " 日 · 实时（含今日）") : "实时数据加载中…";
    }
    var sd = $("#structDate");
    if (sd && EM.ready && liveDate) sd.textContent = liveDate;
    if (typeof renderFlowLegend === "function") renderFlowLegend();
    renderFlowDelta();
    renderLiveStamp();
  };

  window.renderFlowDelta = function () {
    var card = $("#flowDelta");
    if (!card) return;
    var pts = (typeof livePts === "function") ? livePts() : [];
    var base = basePoint();
    var d5 = delta5("main");
    var tone = function (v) { return v > 0.0005 ? "up" : v < -0.0005 ? "down" : "flat"; };
    if (!EM.ready || pts.length < 2 || d5 === null) {
      card.className = "flow-delta reveal in";
      $("#fdVerdict").textContent = !EM.ready ? "资金流实时数据加载中…" : "近 5 分钟资金变化待采集";
      $("#fdVerdict").className = "fd__verdict";
      $("#fdAmount").textContent = "--";
      $("#fdAmount").className = "fd__amount";
      $("#fdTimes").textContent = pts.length ? "仅 " + pts.length + " 条快照" : "--";
      $("#fdBreakdown").innerHTML = "";
      return;
    }
    var inflow = d5 > 0.0005, outflow = d5 < -0.0005;
    card.className = "flow-delta reveal in " + (inflow ? "inflow" : outflow ? "outflow" : "");
    $("#fdVerdict").textContent = inflow ? "近 5 分钟资金流入" : outflow ? "近 5 分钟资金流出" : "近 5 分钟资金持平";
    $("#fdVerdict").className = "fd__verdict " + tone(d5);
    $("#fdAmount").textContent = (d5 > 0 ? "+" : "") + d5.toFixed(2) + " 亿";
    $("#fdAmount").className = "fd__amount " + tone(d5);
    $("#fdTimes").textContent = pts[pts.length - 1].t + " vs " + base.t;
    $("#fdBreakdown").innerHTML = [
      ["特大单", delta5("xl")], ["大单", delta5("big")],
      ["中单", delta5("mid")], ["小单", delta5("small")]
    ].map(function (row) {
      var name = row[0], v = row[1];
      return v === null ? "" :
        '<div class="fd-mini">' +
        '<div class="k">' + name + ' · 近5分钟</div>' +
        '<div class="v ' + tone(v) + '">' + (v > 0 ? "+" : "") + v.toFixed(2) + ' 亿</div>' +
        '</div>';
    }).join("");
  };

  var origDrawFlowTrend = window.drawFlowTrend;
  window.drawFlowTrend = function () {
    var cv = $("#flowTrend");
    if (!cv) return;
    if (!EM.ready) {
      var c = setupCanvas(cv, 300);
      c.ctx.clearRect(0, 0, c.w, c.h);
      c.ctx.textAlign = "center";
      c.ctx.fillStyle = "#c6d0ca";
      c.ctx.font = "12px sans-serif";
      c.ctx.fillText("资金流实时数据加载中…", c.w / 2, c.h / 2);
      return;
    }
    if (isM5()) { origDrawFlowTrend(); return; }
    var saved = {
      dates: DATA.flowHist.dates,
      xl: DATA.flowHist.xl,
      big: DATA.flowHist.big,
      mid: DATA.flowHist.mid,
      small: DATA.flowHist.small
    };
    DATA.flowHist.dates = EM.daily.dates.slice();
    DATA.flowHist.xl = EM.daily.xl.slice();
    DATA.flowHist.big = EM.daily.big.slice();
    DATA.flowHist.mid = EM.daily.mid.slice();
    DATA.flowHist.small = EM.daily.small.slice();
    try {
      origDrawFlowTrend();
    } finally {
      DATA.flowHist.dates = saved.dates;
      DATA.flowHist.xl = saved.xl;
      DATA.flowHist.big = saved.big;
      DATA.flowHist.mid = saved.mid;
      DATA.flowHist.small = saved.small;
    }
  };

  var origRenderFlow5d = window.renderFlow5d;
  window.renderFlow5d = function () {
    var box = $("#flow5dBars");
    if (!box) return;
    if (!EM.ready) {
      box.innerHTML = '<div class="limit-empty" style="grid-column:1/-1">资金流实时数据加载中…</div>';
      setTxt("flow5dSrc", "实时加载中");
      return;
    }
    origRenderFlow5d();
    setTxt("flow5dSrc", "东方财富 · 日度（含今日实时）");
  };

  var origRenderFlow20 = window.renderFlow20;
  window.renderFlow20 = function () {
    var box = $("#flow20d");
    if (!box) return;
    if (!EM.ready) {
      box.innerHTML = '<div class="limit-empty">资金流实时数据加载中…</div>';
      return;
    }
    origRenderFlow20();
  };

  function drawPrevLive(today) {
    var cv = $("#fpChart");
    if (!cv) return;
    var c = setupCanvas(cv, 150);
    var ctx = c.ctx, w = c.w, h = c.h;
    ctx.clearRect(0, 0, w, h);
    if (today.length < 2) {
      ctx.textAlign = "center"; ctx.fillStyle = "#c6d0ca"; ctx.font = "12px sans-serif";
      ctx.fillText("资金流实时数据加载中…", w / 2, h / 2);
      return;
    }
    var tmin = function (t) {
      var a = String(t).split(":");
      var m = (+a[0]) * 60 + (+a[1] || 0);
      return Math.max(570, Math.min(900, m));
    };
    var pad = { l: 68, r: 62, t: 14, b: 20 };
    var pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    var all = today.map(function (d) { return d[1]; });
    var lo = Math.min.apply(null, [0].concat(all));
    var hi = Math.max.apply(null, [0].concat(all));
    if (hi - lo < 1) { hi += 1; lo -= 1; }
    var padv = (hi - lo) * 0.12 || 1; lo -= padv; hi += padv;
    var X = function (t) { return pad.l + (tmin(t) - 570) / 330 * pw; };
    var Y = function (v) { return pad.t + ph - (v - lo) / (hi - lo) * ph; };

    ctx.font = "10px monospace"; ctx.textAlign = "right";
    if (typeof niceTicks === "function") {
      niceTicks(lo, hi, 4).forEach(function (v) {
        var yy = Y(v);
        ctx.strokeStyle = COLORS.grid; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(pad.l, yy); ctx.lineTo(w - pad.r, yy); ctx.stroke();
        if (v === 0) { ctx.font = "700 11px monospace"; ctx.fillStyle = "#f2f6f4"; }
        else { ctx.font = "10px monospace"; ctx.fillStyle = COLORS.text; }
        ctx.fillText(fmt(v, 0), pad.l - 8, yy + 3);
      });
    }
    ctx.strokeStyle = "rgba(235,245,240,.58)"; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(pad.l, Y(0)); ctx.lineTo(w - pad.r, Y(0)); ctx.stroke();
    ctx.lineWidth = 1;

    ctx.textAlign = "center"; ctx.fillStyle = "#8b978f";
    [["09:30", 570], ["10:30", 630], ["午休", 690], ["14:00", 780], ["15:00", 900]].forEach(function (lab) {
      ctx.fillText(lab[0], pad.l + (lab[1] - 570) / 330 * pw, h - 5);
    });

    var lineCol = COLORS.accent;
    ctx.beginPath();
    today.forEach(function (d, i) { var xx = X(d[0]), yy = Y(d[1]); if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); });
    ctx.strokeStyle = lineCol; ctx.lineWidth = 1.9; ctx.lineJoin = "round"; ctx.stroke();
    ctx.beginPath();
    today.forEach(function (d, i) { var xx = X(d[0]), yy = Y(d[1]); if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); });
    ctx.lineTo(X(today[today.length - 1][0]), Y(0)); ctx.lineTo(X(today[0][0]), Y(0)); ctx.closePath();
    ctx.fillStyle = "rgba(245,177,77,.08)"; ctx.fill();

    var td = today[today.length - 1], tx = X(td[0]), ty = Y(td[1]);
    ctx.beginPath(); ctx.arc(tx, ty, 2.6, 0, Math.PI * 2); ctx.fillStyle = lineCol; ctx.fill();

    ctx.strokeStyle = lineCol; ctx.globalAlpha = .55; ctx.setLineDash([5, 4]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.l, ty); ctx.lineTo(w - pad.r, ty); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.font = "10px monospace";
    var tagTxt = sgn(td[1], 1) + "亿";
    var tagW = pad.l - 6, tagH = 14;
    var tagY = Math.max(pad.t, Math.min(pad.t + ph - tagH, ty - tagH / 2));
    roundRect(ctx, 2, tagY, tagW, tagH, 3);
    ctx.fillStyle = "rgba(14,19,17,.94)"; ctx.fill();
    ctx.strokeStyle = lineCol; ctx.globalAlpha = .55; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = "#f5c87e"; ctx.textAlign = "center";
    ctx.fillText(tagTxt, 2 + tagW / 2, tagY + 11);
  }

  window.renderFlowPrev = function () {
    var box = $("#flowPrev");
    if (!box) return;
    var pts = (typeof livePts === "function") ? livePts() : [];
    var key = (typeof FP_METRIC !== "undefined") ? FP_METRIC : "main";
    var today = pts.map(function (p) { return [String(p.t), +pval(p, key) || 0]; });
    var prev = (typeof LIVE !== "undefined" && LIVE && LIVE.prev) ? LIVE.prev : null;
    var prevVal = (prev && prev.daily && prev.daily[key] != null) ? +prev.daily[key] : (prev && key === "main" && prev.dailyMain != null ? +prev.dailyMain : null);
    var todayVal = today.length ? today[today.length - 1][1] : null;
    var asof = today.length ? today[today.length - 1][0] : "";
    var name = (typeof FP_NAMES !== "undefined" && FP_NAMES[key]) ? FP_NAMES[key] : "主力净额";
    var diff = (todayVal != null && prevVal != null) ? todayVal - prevVal : null;

    setTxt("fpSub", EM.ready ? (name + " · 今日实时 vs 昨日全天") : "实时数据加载中…");
    setTxt("fpTodayLbl", "今日实时（截至 " + (asof || "—") + "）");
    setTxt("fpPrevLbl", prev ? ("昨日全天（" + prev.date + "）") : "昨日全天（—）");
    var valTxt = function (v) { return v == null ? "—" : (sgn(v, 2) + " 亿"); };
    var tEl = $("#fpToday"), pEl = $("#fpPrev"), dEl = $("#fpDelta");
    if (tEl) { tEl.textContent = valTxt(todayVal); tEl.className = "num " + (todayVal == null ? "flat" : cls(todayVal)); }
    if (pEl) { pEl.textContent = valTxt(prevVal); pEl.className = "num " + (prevVal == null ? "flat" : cls(prevVal)); }
    if (dEl) { dEl.textContent = diff == null ? "—" : (sgn(diff, 2) + " 亿"); dEl.className = "num " + (diff == null ? "flat" : cls(diff)); }

    var verdict = "等待实时数据…";
    if (diff != null) {
      var fw = function (v) { return v >= 0 ? "净流入" : "净流出"; };
      if (Math.abs(diff) < 0.005) verdict = "与昨日全天持平（" + fw(todayVal) + " " + fmt(Math.abs(todayVal), 1) + " 亿）";
      else if (todayVal >= 0 && prevVal < 0) verdict = "由昨日全天" + fw(prevVal) + " " + fmt(Math.abs(prevVal), 1) + " 亿转为" + fw(todayVal) + " " + fmt(todayVal, 1) + " 亿";
      else if (todayVal < 0 && prevVal >= 0) verdict = "由昨日全天" + fw(prevVal) + " " + fmt(prevVal, 1) + " 亿转为" + fw(todayVal) + " " + fmt(Math.abs(todayVal), 1) + " 亿";
      else if (todayVal >= 0 && prevVal >= 0) verdict = Math.abs(todayVal) >= Math.abs(prevVal) ? ("较昨日全天多流入 " + fmt(Math.abs(diff), 1) + " 亿") : ("较昨日全天少流入 " + fmt(Math.abs(diff), 1) + " 亿");
      else verdict = todayVal <= prevVal ? ("较昨日全天多流出 " + fmt(Math.abs(diff), 1) + " 亿") : ("较昨日全天少流出 " + fmt(Math.abs(diff), 1) + " 亿");
    } else if (!EM.ready) {
      verdict = "资金流实时数据加载中…";
    }
    setTxt("fpVerdict", verdict);
    setTxt("fpAsOf", today.length ? ("截至 " + asof + " · " + EM.date + " 实时 vs 昨日 " + (prev ? prev.date : "—") + " 全天") : "");
    setTxt("fpSrc", "东方财富 · 含今日实时");

    var nBox = $("#fpNodes");
    if (nBox) { nBox.hidden = true; nBox.innerHTML = ""; }
    var blg = $("#fpBandLg");
    if (blg) blg.hidden = true;
    var db = $("#fpDiffBtn");
    if (db) db.style.display = "none";
    var lgT = $("#fpLgToday");
    if (lgT) lgT.innerHTML = "<i></i>今日实时累计";
    var lgP = $("#fpLgPrev");
    if (lgP) lgP.style.display = "none";

    if (EM.ready && today.length >= 2) {
      drawPrevLive(today);
    } else {
      drawPrevLive([]);
    }
    $("#fpNote").innerHTML = "口径：东方财富沪深两市资金流（上证指数 + 深证综指合计，单位亿元），今日为盘中实时累计、每 15 秒同步；昨日全天为上一交易日全天净额。<b>当前暂无昨日分钟级分时，因此这里是「今日实时累计 vs 昨日全天」的日度对比，不是昨日同一分钟对比。</b>";
  };

  window.pollFlowApi = async function () {
    if (EM.polling) return;
    EM.polling = true;
    try {
      var loadP = loadEm(false);
      var countP = refreshCounts();
      await loadP;
      await countP;

      var last = EM.points[EM.points.length - 1];
      var rows = EM.dailyRows;
      var prevRows = rows.filter(function (r) { return r.date < EM.date; });
      var prevRow = prevRows[prevRows.length - 1];
      var prev = null;
      if (prevRow) {
        prev = {
          date: prevRow.date,
          kind: "daily",
          dailyMain: prevRow.main,
          daily: { xl: prevRow.xl, big: prevRow.big, mid: prevRow.mid, small: prevRow.small, main: prevRow.main }
        };
      }
      var dailyMain = rows.map(function (r) { return [r.date, r.main]; });
      LIVE = {
        date: EM.date,
        updated: EM.date + "T" + EM.updated,
        source: "东方财富 沪深两市资金流（上证指数 + 深证综指，含今日实时）",
        unit: "亿元",
        points: EM.points,
        stale: !!EM.stale,
        fiveDay: dailyMain.slice(-5),
        hist20: dailyMain.slice(-20),
        note: "",
        prev: prev,
        histBand: null,
        counts: EM.counts || null
      };
      LIVE_FLOW_LAST = last;
      LIVE_STATE.flow = true;
      flowApiOk = true;
      syncMarketFromLive();
      renderCatCards();
      renderFlow5d();
      renderFlow20();
      renderFlowPrev();
      if (isM5()) drawFlowTrend();
      renderLiveStamp();
      if (!userPickedRange && !isM5()) {
        var btn = document.querySelector('#flowRange .tab[data-r="m5"]');
        if (btn) btn.click();
      }
    } catch (e) {
      if (EM.ready) {
        EM.stale = true;
        try { if (LIVE) { LIVE.stale = true; renderCatCards(); renderLiveStamp(); } } catch (_) { }
      } else {
        flowApiOk = false;
        try { renderCatCards(); drawFlowTrend(); renderLiveStamp(); } catch (_) { }
      }
    } finally {
      EM.polling = false;
    }
  };

  function patchNoteText() {
    var note = document.querySelector(".flow-note");
    if (!note) return;
    note.innerHTML = "分类按 <b>特大单 / 大单 / 中单 / 小单 四类</b>观察；主力 = 特大单 + 大单，仅作汇总。<b>实时数据源：东方财富沪深两市资金流（上证指数 + 深证综指合计，单位亿元）</b>，今日分钟累计与今日日度值均随页面每 15 秒同步，今日实时值会直接写入四类卡片与 5 / 10 / 20 日走势的最后一天；历史交易日为东方财富日度四类数据（收盘后不再变化）。「较昨日同期」当前为今日实时累计 vs 昨日全天（日度口径），昨日分钟级分时暂未接入，不做昨日同一分钟对比。数据仅作研究参考，不构成投资建议。";
  }

  patchNoteText();
  setTimeout(function () {
    try {
      if (typeof renderFlowLegend === "function") renderFlowLegend();
      if (typeof renderCatCards === "function") renderCatCards();
    } catch (e) { }
  }, 0);
})();
