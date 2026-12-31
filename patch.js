(function () {
  if (window.__catLivePatchV2) return;
  window.__catLivePatch = true;
  window.__catLivePatchV2 = true;

  /* 较昨日同期图：去掉当前时点竖向虚线与端点文字，只保留 0 轴、横向虚线、左侧金额标签 */
  window.drawFlowPrevChart = function (today, ps, asof, band, diffMode) {
    var cv = $("#fpChart");
    if (!cv) return;
    var cc = setupCanvas(cv, 150);
    var ctx = cc.ctx, w = cc.w, h = cc.h;
    ctx.clearRect(0, 0, w, h);
    if (today.length < 2) {
      ctx.textAlign = "center"; ctx.fillStyle = "#c6d0ca"; ctx.font = "12px sans-serif";
      ctx.fillText("较昨日同期待实时资金流接通（/api/flow）后显示", w / 2, h / 2);
      return;
    }
    var tmin = function (t) { var a = String(t).split(":"); return clamp((+a[0]) * 60 + (+a[1] || 0), 570, 900); };
    var series = today, yBand = band || null;
    if (diffMode) {
      if (!ps.length) {
        ctx.textAlign = "center"; ctx.fillStyle = "#c6d0ca"; ctx.font = "12px sans-serif";
        ctx.fillText("昨日分时尚未归档，暂不能画差值曲线", w / 2, h / 2);
        return;
      }
      series = [];
      today.forEach(function (d) { var pv = fpAt(ps, d[0]); if (pv != null) series.push([d[0], +(d[1] - pv).toFixed(4)]); });
      if (series.length < 2) {
        ctx.textAlign = "center"; ctx.fillStyle = "#c6d0ca"; ctx.font = "12px sans-serif";
        ctx.fillText("今日与昨日分时暂无重叠时段", w / 2, h / 2);
        return;
      }
      yBand = (band && band.length) ? band.map(function (d) {
        var pv = fpAt(ps, d[0]);
        return pv == null ? null : [d[0], +(d[1] - pv).toFixed(4), +(d[2] - pv).toFixed(4), +(d[3] - pv).toFixed(4)];
      }).filter(Boolean) : null;
    }
    var pad = { l: 68, r: 62, t: 14, b: 20 };
    var pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    var all = series.map(function (d) { return d[1]; })
      .concat(yBand ? yBand.map(function (d) { return d[2]; }).concat(yBand.map(function (d) { return d[3]; })) : [])
      .concat(diffMode ? [] : ps.map(function (d) { return d[1]; }));
    var lo = Math.min(0, ...all), hi = Math.max(0, ...all);
    if (hi - lo < 1) { hi += 1; lo -= 1; }
    var padv = (hi - lo) * .12 || 1; lo -= padv; hi += padv;
    var X = function (t) { return pad.l + (tmin(t) - 570) / 330 * pw; };
    var Y = function (v) { return pad.t + ph - (v - lo) / (hi - lo) * ph; };

    ctx.font = "10px monospace"; ctx.textAlign = "right";
    niceTicks(lo, hi, 4).forEach(function (v) {
      var yy = Y(v);
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad.l, yy); ctx.lineTo(w - pad.r, yy); ctx.stroke();
      if (v === 0) { ctx.font = "700 11px monospace"; ctx.fillStyle = "#f2f6f4"; }
      else { ctx.font = "10px monospace"; ctx.fillStyle = COLORS.text; }
      ctx.fillText(fmt(v, 0), pad.l - 8, yy + 3);
    });
    ctx.strokeStyle = "rgba(235,245,240,.58)"; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(pad.l, Y(0)); ctx.lineTo(w - pad.r, Y(0)); ctx.stroke(); ctx.lineWidth = 1;

    ctx.textAlign = "center"; ctx.fillStyle = "#8b978f";
    [["09:30", 570], ["10:30", 630], ["午休", 690], ["14:00", 780], ["15:00", 900]].forEach(function (d) {
      ctx.fillText(d[0], pad.l + (d[1] - 570) / 330 * pw, h - 5);
    });

    if (yBand && yBand.length > 1) {
      ctx.beginPath();
      yBand.forEach(function (d, i) { var xx = X(d[0]), yy = Y(d[3]); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); });
      for (var i = yBand.length - 1; i >= 0; i--) ctx.lineTo(X(yBand[i][0]), Y(yBand[i][2]));
      ctx.closePath();
      ctx.fillStyle = diffMode ? "rgba(111,211,255,.09)" : "rgba(170,180,175,.12)"; ctx.fill();
      ctx.beginPath();
      yBand.forEach(function (d, i) { var xx = X(d[0]), yy = Y(d[1]); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); });
      ctx.strokeStyle = "rgba(200,208,203,.55)"; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.stroke(); ctx.setLineDash([]);
    }
    if (!diffMode && ps.length > 1) {
      ctx.beginPath();
      ps.forEach(function (d, i) { var xx = X(d[0]), yy = Y(d[1]); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); });
      ctx.strokeStyle = "rgba(170,180,175,.85)"; ctx.lineWidth = 1.4; ctx.setLineDash([5, 4]); ctx.lineJoin = "round";
      ctx.stroke(); ctx.setLineDash([]);
    }
    var lineCol = diffMode ? "#6fd3ff" : COLORS.accent;
    var fillCol = diffMode ? "rgba(111,211,255,.10)" : "rgba(245,177,77,.08)";
    ctx.beginPath();
    series.forEach(function (d, i) { var xx = X(d[0]), yy = Y(d[1]); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); });
    ctx.strokeStyle = lineCol; ctx.lineWidth = 1.9; ctx.lineJoin = "round"; ctx.stroke();
    ctx.beginPath();
    series.forEach(function (d, i) { var xx = X(d[0]), yy = Y(d[1]); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); });
    ctx.lineTo(X(series[series.length - 1][0]), Y(0)); ctx.lineTo(X(series[0][0]), Y(0)); ctx.closePath();
    ctx.fillStyle = fillCol; ctx.fill();

    var td = series[series.length - 1], tx = X(td[0]), ty = Y(td[1]);
    ctx.beginPath(); ctx.arc(tx, ty, 2.6, 0, Math.PI * 2); ctx.fillStyle = lineCol; ctx.fill();
    ctx.strokeStyle = lineCol; ctx.globalAlpha = .55; ctx.setLineDash([5, 4]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.l, ty); ctx.lineTo(w - pad.r, ty); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.font = "10px monospace";
    var tagTxt = sgn(td[1], 1) + "亿";
    var tagW = pad.l - 6, tagH = 14;
    var tagY = clamp(ty - tagH / 2, pad.t, pad.t + ph - tagH);
    roundRect(ctx, 2, tagY, tagW, tagH, 3);
    ctx.fillStyle = "rgba(14,19,17,.94)"; ctx.fill();
    ctx.strokeStyle = lineCol; ctx.globalAlpha = .55; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = diffMode ? "#9fe3ff" : "#f5c87e"; ctx.textAlign = "center";
    ctx.fillText(tagTxt, 2 + tagW / 2, tagY + 11);

    if (!diffMode && ps.length) {
      var pi = -1;
      for (var j = 0; j < ps.length; j++) { if (ps[j][0] <= asof) pi = j; else break; }
      if (pi >= 0) {
        var pd0 = ps[pi];
        ctx.beginPath(); ctx.arc(X(pd0[0]), Y(pd0[1]), 2.2, 0, Math.PI * 2); ctx.fillStyle = "#aab4af"; ctx.fill();
      }
    }
  };

  function _liveLastVal(key) {
    var pts = (typeof livePts === "function") ? livePts() : [];
    if (!pts.length) return null;
    var p = pts[pts.length - 1];
    if (!p) return null;
    if (key === "main") return (+p.xl || 0) + (+p.big || 0);
    return p[key] == null ? null : +p[key];
  }

  window.renderFlowLegend = function () {
    var box = $("#flowLegend");
    if (!box) return;
    box.innerHTML = FLOW_SERIES.map(function (s) {
      var last = _liveLastVal(s.key);
      return '<button class="lg-btn" data-key="' + s.key + '" aria-pressed="' + flowVisible[s.key] + '">' +
        '<i style="background:' + s.color + '"></i>' + s.name + '<b class="' + cls(last) + '">' + sgn(last) + '</b></button>';
    }).join("");
    box.querySelectorAll(".lg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        flowVisible[btn.dataset.key] = !flowVisible[btn.dataset.key];
        renderFlowLegend();
        drawFlowTrend();
      });
    });
  };

  function _toMin(t) {
    var a = String(t || "").split(":");
    var h = parseInt(a[0], 10), m = parseInt(a[1], 10);
    if (!isFinite(h)) return NaN;
    return h * 60 + (isFinite(m) ? m : 0);
  }
  function _base5(pts) {
    if (!pts || pts.length < 2) return null;
    var lt = _toMin(pts[pts.length - 1].t);
    if (!isFinite(lt)) return null;
    for (var i = pts.length - 1; i >= 0; i--) {
      if (_toMin(pts[i].t) <= lt - 5) return pts[i];
    }
    return null;
  }
  function _delta5(key) {
    var pts = (typeof livePts === "function") ? livePts() : [];
    var base = _base5(pts);
    if (!base || pts.length < 2) return null;
    var a = _liveLastVal(key);
    var b = key === "main" ? ((+base.xl || 0) + (+base.big || 0)) : (base[key] == null ? null : +base[key]);
    if (a === null || b === null) return null;
    return a - b;
  }

  window.renderFlowDelta = function () {
    var card = $("#flowDelta");
    if (!card) return;
    var pts = (typeof livePts === "function") ? livePts() : [];
    var base = _base5(pts);
    var d5 = _delta5("main");
    var tone = function (v) { return v > 0.0005 ? "up" : v < -0.0005 ? "down" : "flat"; };
    if (pts.length < 2 || d5 === null || !base) {
      card.className = "flow-delta reveal in";
      setTxt("fdVerdict", (LIVE && LIVE.date && LIVE.date !== new Date().toLocaleDateString("sv-SE")) ? "今日分钟级资金流待接通" : "近 5 分钟资金变化待采集");
      var vEl0 = $("#fdVerdict");
      if (vEl0) vEl0.className = "fd__verdict";
      var aEl0 = $("#fdAmount");
      if (aEl0) { aEl0.textContent = "--"; aEl0.className = "fd__amount"; }
      setTxt("fdTimes", pts.length ? "仅 " + pts.length + " 条快照" : "--");
      var bEl0 = $("#fdBreakdown");
      if (bEl0) bEl0.innerHTML = "";
      return;
    }
    var inflow = d5 > 0.0005, outflow = d5 < -0.0005;
    card.className = "flow-delta reveal in " + (inflow ? "inflow" : outflow ? "outflow" : "");
    var vEl = $("#fdVerdict");
    if (vEl) { vEl.textContent = inflow ? "近 5 分钟资金流入" : outflow ? "近 5 分钟资金流出" : "近 5 分钟资金持平"; vEl.className = "fd__verdict " + tone(d5); }
    var aEl = $("#fdAmount");
    if (aEl) { aEl.textContent = (d5 > 0 ? "+" : "") + d5.toFixed(2) + " 亿"; aEl.className = "fd__amount " + tone(d5); }
    var lastT = pts[pts.length - 1].t;
    setTxt("fdTimes", lastT + " vs " + base.t);
    var bEl = $("#fdBreakdown");
    if (bEl) {
      bEl.innerHTML = [["特大单", _delta5("xl")], ["大单", _delta5("big")], ["中单", _delta5("mid")], ["小单", _delta5("small")]].map(function (row) {
        var name = row[0], v = row[1];
        return v === null ? "" : '<div class="fd-mini"><div class="k">' + name + ' · 近5分钟</div><div class="v ' + tone(v) + '">' + (v > 0 ? "+" : "") + v.toFixed(2) + ' 亿</div></div>';
      }).join("");
    }
  };

  window.renderCatCards = function () {
    var grid = $("#catGrid");
    if (!grid) return;
    var pts = (typeof livePts === "function") ? livePts() : [];
    var stampT = pts.length ? String(pts[pts.length - 1].t || "").slice(0, 5) : "";
    var cards = FLOW_CATS.map(function (c) {
      var series = [];
      pts.forEach(function (p) {
        var v = c.key === "main" ? ((+p.xl || 0) + (+p.big || 0)) : p[c.key];
        if (v !== null && v !== undefined) series.push(+v || 0);
      });
      var last = series.length ? series[series.length - 1] : null;
      var d5 = _delta5(c.key);
      var d5html = d5 === null
        ? '<span style="color:var(--faint)">—</span>'
        : '<b class="' + cls(d5) + '">' + sgn(d5) + '</b>';
      return '<div class="cat-card">' +
        '<div class="h"><span>' + c.name + '</span><i style="background:' + c.color + '"></i></div>' +
        '<div class="v ' + cls(last) + '">' + sgn(last) + '<small style="font-size:10px;color:var(--faint);font-weight:400"> 亿</small></div>' +
        '<div class="s">' + deltaLabel() + ' ' + d5html + '</div>' +
        '<div class="s">今日实时累计' + (stampT ? ' · 截至 ' + stampT : '') + '</div>' +
        '<canvas data-cat="' + c.key + '" aria-label="' + c.name + '今日分钟净额曲线"></canvas>' +
        '</div>';
    }).join("");
    grid.innerHTML = cards;
    grid.querySelectorAll("canvas").forEach(function (cv) {
      var key = cv.dataset.cat;
      var color = (FLOW_CATS.find(function (c) { return c.key === key; }) || FLOW_CATS[0]).color;
      var arr = [];
      pts.forEach(function (p) {
        var v = key === "main" ? ((+p.xl || 0) + (+p.big || 0)) : p[key];
        if (v !== null && v !== undefined) arr.push(+v || 0);
      });
      drawCatSpark(cv, arr.length ? arr : [0, 0], color);
    });
    var lbl = $("#flowRangeLabel");
    if (lbl) {
      lbl.textContent = isM5()
        ? "今日 5 分钟档 · 09:30–15:00 · 实时"
        : (flowRange + " 日 · 历史归档（截至 12-28，四类暂无实时日度源）");
    }
    var sd = $("#structDate");
    if (sd && flowApiOk && LIVE && LIVE.date) sd.textContent = LIVE.date;
    if (typeof renderFlowDelta === "function") renderFlowDelta();
    renderLiveStamp();
  };

  window.renderFlowPrev = function () {
    var box = $("#flowPrev");
    if (!box) return;
    var pts = (typeof livePts === "function") ? livePts() : [];
    var key = (typeof FP_METRIC !== "undefined") ? FP_METRIC : "main";
    var today = pts.map(function (p) {
      var v = key === "main" ? ((+p.xl || 0) + (+p.big || 0)) : p[key];
      return [String(p.t).slice(0, 5), +v || 0];
    });
    var prev = (typeof LIVE !== "undefined" && LIVE && LIVE.prev) ? LIVE.prev : null;
    var prevVal = null;
    if (prev) {
      if (prev.daily && prev.daily[key] != null) prevVal = +prev.daily[key];
      else if (key === "main" && prev.dailyMain != null) prevVal = +prev.dailyMain;
    }
    var todayVal = today.length ? today[today.length - 1][1] : null;
    var asof = today.length ? today[today.length - 1][0] : "";
    var name = (typeof FP_NAMES !== "undefined" && FP_NAMES[key]) ? FP_NAMES[key] : "主力净额";
    var diff = (todayVal != null && prevVal != null) ? todayVal - prevVal : null;

    setTxt("fpSub", name + " · 今日实时 vs 昨日全天");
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
    } else if (!prev) {
      verdict = "暂无昨日全天数据";
    } else {
      verdict = "昨日四类分时尚未归档，仅主力有昨日全天对比";
    }
    setTxt("fpVerdict", verdict);
    setTxt("fpAsOf", today.length ? ("截至 " + asof + " · " + (LIVE && LIVE.date ? LIVE.date : "") + " 实时 vs 昨日 " + (prev ? prev.date : "—") + " 全天") : "");
    setTxt("fpSrc", "腾讯资金流 · 实时");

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

    if (today.length >= 2) {
      window.drawFlowPrevChart(today, [], asof, null, false);
    } else {
      window.drawFlowPrevChart([], [], asof, null, false);
    }
    var note = $("#fpNote");
    if (note) {
      note.innerHTML = "口径：腾讯逐笔分档（/api/flow 实时，沪深两市合计，单位亿元）；今日为盘中实时累计，每 6 秒同步；昨日全天为上一交易日腾讯日度主力净额。<b>昨日四类分钟分时尚未归档，因此四类暂只展示今日实时，主力按「今日实时 vs 昨日全天」对比；下一交易日起可逐类按昨日同一分钟对比。</b>";
    }
  };

  /* 个股资金流：今日总资金总览 + 今日四类净额 + 较5分钟前四类变化 */
  (function () {
    if (document.getElementById("sdFlowSumV2Css")) return;
    var st = document.createElement("style");
    st.id = "sdFlowSumV2Css";
    st.textContent = "\n" +
      "#sdFlowSum.sd-flowsum{display:block !important; padding:8px 14px 6px !important}\n" +
      "#sdFlowSum .fs-ov-hd{display:flex; align-items:baseline; justify-content:space-between; gap:8px; margin:0 0 6px; font-size:11px; color:var(--muted); line-height:1.4}\n" +
      "#sdFlowSum .fs-ov-hd small{font-size:10px; color:var(--faint); font-weight:400; white-space:nowrap}\n" +
      "#sdFlowSum .fs-overview{display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:6px 8px; margin-bottom:9px}\n" +
      "#sdFlowSum .fs-ov{border:1px solid rgba(255,255,255,.08); border-radius:7px; padding:6px 8px; background:rgba(255,255,255,.025); display:flex; flex-direction:column; gap:3px; min-width:0}\n" +
      "#sdFlowSum .fs-ov span{font-size:10px; color:var(--faint); white-space:nowrap}\n" +
      "#sdFlowSum .fs-ov b{font-family:var(--mono); font-size:13px; font-weight:600; line-height:1.25; white-space:nowrap}\n" +
      "#sdFlowSum .fs-ov b small{font-size:9px; font-weight:400; color:var(--faint); margin-left:2px}\n" +
      "#sdFlowSum .fs-sec-hd{display:flex; align-items:baseline; justify-content:space-between; gap:8px; margin:0 0 6px; font-size:11px; color:var(--muted); line-height:1.4}\n" +
      "#sdFlowSum .fs-sec-hd small{font-size:10px; color:var(--faint); font-weight:400; white-space:nowrap}\n" +
      "#sdFlowSum .fs-grid{display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:6px 10px}\n" +
      "#sdFlowSum .fs-cell{border:1px solid rgba(255,255,255,.07); border-radius:7px; padding:6px 8px; background:rgba(255,255,255,.02); display:flex; flex-direction:column; gap:3px}\n" +
      "#sdFlowSum .fs-cell span{font-size:10px; color:var(--faint); display:flex; align-items:center; gap:4px}\n" +
      "#sdFlowSum .fs-dot{width:6px; height:6px; border-radius:50%; display:inline-block; flex:none}\n" +
      "#sdFlowSum .fs-cell b{font-family:var(--mono); font-size:13px; font-weight:500; line-height:1.25}\n" +
      "#sdFlowSum .fs-cell b small{font-size:9px; font-weight:400; color:var(--faint); margin-left:2px}\n" +
      "#sdFlowSum .fs-delta{display:block; margin-top:8px; padding-top:7px; border-top:1px dashed rgba(255,255,255,.10)}\n" +
      "#sdFlowSum .fs-delta-hd{display:flex; align-items:baseline; justify-content:space-between; gap:8px; margin-bottom:5px; font-size:11px; color:var(--muted); line-height:1.4}\n" +
      "#sdFlowSum .fs-delta-hd small{font-size:10px; color:var(--faint); font-family:var(--mono); font-weight:400}\n" +
      "#sdFlowSum .fs-delta-grid{display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:4px 6px}\n" +
      "#sdFlowSum .fs-delta-cell{border:1px solid rgba(255,255,255,.06); border-radius:7px; padding:5px 6px; background:rgba(255,255,255,.015); display:flex; flex-direction:column; gap:2px; min-width:0}\n" +
      "#sdFlowSum .fs-delta-cell span{font-size:10px; color:var(--faint); display:flex; align-items:center; gap:3px; white-space:nowrap}\n" +
      "#sdFlowSum .fs-delta-cell b{font-family:var(--mono); font-size:12px; font-weight:600; line-height:1.3}\n" +
      "#sdFlowSum .fs-delta-empty{font-size:10px; color:var(--faint); padding:2px 0}\n" +
      "#sdFlowSum .fs-note{margin-top:6px; font-size:10px; color:var(--faint); line-height:1.65}\n" +
      "#sdFlowSum .fs-note b{font-family:var(--mono); color:var(--muted); font-weight:500}\n" +
      "@media(max-width:360px){#sdFlowSum.sd-flowsum{padding:8px 10px 6px !important} #sdFlowSum .fs-delta-grid{gap:4px} #sdFlowSum .fs-delta-cell{padding:5px 4px}}\n";
    document.head.appendChild(st);

    window.sdRenderFlowSum = function () {
      var box = document.querySelector("#sdFlowSum");
      if (!box) return;
      var f = SD.flow;
      if (!f) { box.hidden = SD.tab !== "flow"; box.innerHTML = '<div class="fs-note">资金流加载中…</div>'; return; }
      box.hidden = SD.tab !== "flow";
      var td = f.today || {};
      var updated = String(f.updated || "").slice(0, 5);
      var cell = function (k, v, color) {
        return '<div class="fs-cell"><span><i class="fs-dot" style="background:' + color + '"></i>' + k + '</span>' +
          '<b class="' + cls(v) + '">' + sgn(v, 2) + '<small>亿</small></b></div>';
      };
      var fiveSum = (f.fiveDay || []).reduce(function (s, x) { return s + (x[1] || 0); }, 0);
      var sumTxt = f.summary || "";
      var d5 = f.delta5;
      var amt = null;
      try {
        var tp = SD.trend && Array.isArray(SD.trend.points) ? SD.trend.points : null;
        if (tp && tp.length) {
          var s = 0;
          tp.forEach(function (p) { if (p && p.amount) s += +p.amount || 0; });
          if (s > 0) amt = s / 1e8;
        }
        if (amt == null && SD.quoteRow && SD.quoteRow[4] != null && isFinite(+SD.quoteRow[4])) amt = +SD.quoteRow[4];
      } catch (e) { }
      var ratio = (amt && amt > 0 && td.main != null && isFinite(+td.main)) ? (+td.main / amt * 100) : null;
      var ovHtml = '<div class="fs-ov-hd"><span>今日总资金</span><small>' + (updated ? '截至 ' + esc(updated) + ' · ' : '') + '单位：亿元</small></div>' +
        '<div class="fs-overview">' +
        '<div class="fs-ov"><span>今日总成交额</span><b>' + (amt == null ? '—' : fmt(amt, 2)) + '<small>亿</small></b></div>' +
        '<div class="fs-ov"><span>主力净额</span><b class="' + cls(td.main) + '">' + sgn(td.main, 2) + '<small>亿</small></b></div>' +
        '<div class="fs-ov"><span>主力占比</span><b class="' + (ratio == null ? '' : cls(ratio)) + '">' + (ratio == null ? '—' : sgn(ratio, 2) + '%') + '</b></div>' +
        '</div>';
      var dcell = function (k, v, color) {
        var nv = (v === null || v === undefined || isNaN(v)) ? 0 : +v;
        if (Math.abs(nv) < 0.005) nv = 0;
        return '<div class="fs-delta-cell"><span><i class="fs-dot" style="background:' + color + '"></i>' + k + '</span>' +
          '<b class="' + cls(nv) + '">' + sgn(nv, 2) + '</b></div>';
      };
      var deltaHtml = d5
        ? '<div class="fs-delta" title="较5分钟前 = 最新累计 − 5 个交易分钟前累计（同一腾讯逐笔分档口径；跨午休按交易分钟计算）">' +
          '<div class="fs-delta-hd"><span>较 5 分钟前</span><small>' + esc(d5.from) + ' → ' + esc(d5.to) + '</small></div>' +
          '<div class="fs-delta-grid">' +
          dcell("特大单", d5.xl, "#ff5d6c") + dcell("大单", d5.big, "#ffb84d") +
          dcell("中单", d5.mid, "#4da3ff") + dcell("小单", d5.small, "#34d399") +
          '</div></div>'
        : '<div class="fs-delta"><div class="fs-delta-hd"><span>较 5 分钟前</span></div><div class="fs-delta-empty">开盘不足 5 分钟，暂无对比</div></div>';
      box.innerHTML =
        ovHtml +
        '<div class="fs-sec-hd"><span>今日各类资金净额</span><small>截至 ' + esc(updated || '—') + ' · 单位：亿元</small></div>' +
        '<div class="fs-grid">' +
        cell("特大单", td.xl, "#ff5d6c") + cell("大单", td.big, "#ffb84d") +
        cell("中单", td.mid, "#4da3ff") + cell("小单", td.small, "#34d399") +
        '</div>' + deltaHtml +
        '<div class="fs-note">' + (sumTxt ? esc(sumTxt).replace(/[。.]$/, "") + "。" : "") +
        '今日主力（特大单 + 大单）<b class="' + cls(td.main) + '">' + sgn(td.main, 2) + ' 亿</b> · 近 5 日主力累计 <b class="' + cls(fiveSum) + '">' + sgn(fiveSum, 2) + ' 亿</b>（逐日柱见下方）· 单位亿元。今日总成交额 = 当日逐分钟成交额合计（买、卖各计一次，总流入 = 总流出 = 成交额）；主力占比 = 主力净额 ÷ 总成交额。较5分钟前 = 最新累计 − 5 个交易分钟前累计。四类按腾讯逐笔金额分档，合计恒为 0，主力 = 特大单 + 大单，不等同于机构真实持仓。</div>';
    };

    var origSdLoadTrend = window.sdLoadTrend;
    if (typeof origSdLoadTrend === "function") {
      window.sdLoadTrend = async function () {
        try {
          return await origSdLoadTrend.apply(this, arguments);
        } finally {
          try {
            if (typeof SD !== "undefined" && SD && SD.visible && SD.tab === "flow" && SD.flow) {
              window.sdRenderFlowSum();
            }
          } catch (e) { }
        }
      };
    }
  })();

  /* 提高实时刷新频率：行情 5 秒、主资金流 6 秒、个股分时 8 秒、个股资金流 4 秒 */
  (function () {
    window.startQuoteFeed = function () {
      pollQuotes();
      loadTrend(0, true);
      setInterval(function () { if (feedGo("quote")) pollQuotes(); }, 5000);
      setInterval(function () {
        if (!feedGo("trend")) return;
        loadTrend(0, true);
        if (opened >= 0 && detailView === "intraday") loadTrend(opened);
        if (SD.code && SD.visible) sdLoadTrend();
      }, 8000);
      setInterval(function () {
        if (feedGo("quote") && SD.code && SD.visible && SD.tab === "flow") sdLoadFlow();
      }, 4000);
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden) {
          pollQuotes();
          loadTrend(0, true);
          if (opened >= 0 && detailView === "intraday") loadTrend(opened);
        }
      });
    };

    window.startLivePolling = function () {
      liveKey = LIVE ? (LIVE.updated || "") + "|" + livePts().length : "";
      renderLiveStamp();
      pollFlowApi();
      setInterval(function () { if (feedGo("flow")) pollFlowApi(); }, 6000);
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden) { _feedSlowAt.flow = Date.now(); pollFlowApi(); }
      });
    };

    var origRenderLiveStamp = window.renderLiveStamp;
    if (typeof origRenderLiveStamp === "function") {
      window.renderLiveStamp = function () {
        origRenderLiveStamp.apply(this, arguments);
        var el = document.querySelector("#liveStamp");
        if (el && el.textContent) el.textContent = el.textContent.replace(/每 15 秒/g, "每 6 秒");
      };
    }

    var origSdSetSrc = window.sdSetSrc;
    if (typeof origSdSetSrc === "function") {
      window.sdSetSrc = function () {
        origSdSetSrc.apply(this, arguments);
        if (typeof SD !== "undefined" && SD && SD.tab === "flow") {
          var el = document.querySelector("#sdSrc");
          if (el && el.textContent) el.textContent = el.textContent.replace(/每 10 秒/g, "每 4 秒");
        }
      };
    }
  })();
})();
