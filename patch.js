(function () {
  if (window.__catLivePatch) return;
  window.__catLivePatch = true;

  function toMin(t) {
    var a = String(t || "").split(":");
    var h = parseInt(a[0], 10), m = parseInt(a[1], 10);
    if (!isFinite(h)) return NaN;
    return h * 60 + (isFinite(m) ? m : 0);
  }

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
    var pts = livePts();
    var base = basePoint();
    if (pts.length < 2 || !base) return null;
    var a = pval(pts[pts.length - 1], key), b = pval(base, key);
    return (a === null || b === null) ? null : a - b;
  }

  function deltaText() {
    var pts = livePts();
    if (pts.length < 2) {
      var today = new Date().toLocaleDateString("sv-SE");
      return (typeof LIVE !== "undefined" && LIVE && LIVE.date && LIVE.date !== today) ? "今日待采集" : "较 5 分钟前";
    }
    var base = basePoint();
    if (!base) return "较 5 分钟前";
    var gap = toMin(pts[pts.length - 1].t) - toMin(base.t);
    if (gap === 5) return "较 5 分钟前";
    return "较 " + String(base.t).slice(0, 5) + "（" + gap + " 分钟前）";
  }

  function latestLive(key) {
    var pts = livePts();
    if (!pts.length) return null;
    return pval(pts[pts.length - 1], key);
  }

  function liveSeries(key) {
    var out = [];
    livePts().forEach(function (p) {
      var v = pval(p, key);
      if (v !== null) out.push(v);
    });
    return out;
  }

  function asOf() {
    var pts = livePts();
    return pts.length ? String(pts[pts.length - 1].t || "").slice(0, 5) : "";
  }

  function histLastDate() {
    try {
      var d = DATA.flowHist && DATA.flowHist.dates;
      return (d && d.length) ? d[d.length - 1] : "12-28";
    } catch (e) { return "12-28"; }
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
      ctx.fillText("等待今日实时", w / 2, h / 2 + 3);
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
    var m5 = isM5();
    box.innerHTML = FLOW_SERIES.map(function (s) {
      var arr = flowValues(s.key);
      var last = m5 ? latestLive(s.key) : arr[arr.length - 1];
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
    var pts = livePts();
    var todayStr = new Date().toLocaleDateString("sv-SE");
    var liveDate = (typeof LIVE !== "undefined" && LIVE && LIVE.date) ? LIVE.date : "";
    var liveIsToday = liveDate === todayStr;
    var stamp = asOf();
    var histLast = histLastDate();

    $("#catGrid").innerHTML = cards.map(function (c) {
      var arr = flowWin(c.key);
      var sum = arr.reduce(function (s, v) { return s + v; }, 0);
      var last = latestLive(c.key);
      var has = last !== null;
      var d5 = delta5(c.key);
      var d5html = d5 === null
        ? '<span style="color:var(--faint)">—</span>'
        : '<b class="' + cls(d5) + '">' + sgn(d5) + '</b>';
      var sub = has
        ? (liveIsToday ? ("今日实时 " + stamp) : ((liveDate ? liveDate.slice(5) : "") + " 累计 " + stamp).trim())
        : "今日实时待接通";
      var valHtml = has
        ? sgn(last) + '<small style="font-size:10px;color:var(--faint);font-weight:400"> 亿</small>'
        : '—<small style="font-size:10px;color:var(--faint);font-weight:400"> 亿</small>';
      return '<div class="cat-card">' +
        '<div class="h"><span>' + c.name + '</span><i style="background:' + c.color + '"></i></div>' +
        '<div class="v ' + (has ? cls(last) : "") + '">' + valHtml + '</div>' +
        '<div class="s">' + sub + '</div>' +
        '<div class="s">' + deltaText() + ' ' + d5html + '</div>' +
        '<div class="s" style="white-space:nowrap;font-size:8.5px;letter-spacing:-.1px">' + cardRange() + '日累计(至' + histLast + ') ' + sgn(sum) + '亿</div>' +
        '<canvas data-cat="' + c.key + '" aria-label="' + c.name + '今日实时累计净额曲线"></canvas>' +
        '</div>';
    }).join("");

    $("#catGrid").querySelectorAll("canvas").forEach(function (cv) {
      var key = cv.dataset.cat;
      var color = (FLOW_CATS.find(function (c) { return c.key === key; }) || FLOW_CATS[0]).color;
      window.drawCatSpark(cv, liveSeries(key), color);
    });

    if (isM5()) {
      $("#flowRangeLabel").textContent = (liveDate && liveDate !== todayStr)
        ? (liveDate.slice(5) + " 收盘快照")
        : (flowApiOk ? "今日 5 分钟档 · 09:30–15:00 · 实时" : "今日 5 分钟档 · 09:30–15:00");
    } else {
      $("#flowRangeLabel").textContent = cardRange() + " 日 · 截至 " + histLast;
    }
    var sd = $("#structDate");
    if (sd && flowApiOk && liveDate) sd.textContent = liveDate;
    if (typeof renderFlowLegend === "function") renderFlowLegend();
    renderFlowDelta();
    renderLiveStamp();
  };

  window.renderFlowDelta = function () {
    var card = $("#flowDelta");
    if (!card) return;
    var pts = livePts();
    var base = basePoint();
    var d5 = delta5("main");
    var tone = function (v) { return v > 0.0005 ? "up" : v < -0.0005 ? "down" : "flat"; };
    if (pts.length < 2 || d5 === null) {
      card.className = "flow-delta reveal in";
      $("#fdVerdict").textContent = (LIVE && LIVE.date && LIVE.date !== new Date().toLocaleDateString("sv-SE"))
        ? "今日分钟级资金流待接通" : "近 5 分钟资金变化待采集";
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

  setTimeout(function () {
    try {
      renderFlowLegend();
      renderCatCards();
      if (isM5()) drawFlowTrend();
    } catch (e) {}
  }, 0);
})();
