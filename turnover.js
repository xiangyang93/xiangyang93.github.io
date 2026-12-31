(function () {
  if (window.__turnoverLivePatch) return;
  window.__turnoverLivePatch = true;
  /* 两市成交额预报：昨日全天、5/20日均改为腾讯日K实时历史（沪+深），不再依赖截至 12-28 的静态快照 */
  (function () {
    var TP_HIST = { dates: [], amounts: [], updated: 0 };
    var TP_LOADING = false, TP_LAST = 0;
    var KLINE_URL = "https://proxy.finance.qq.com/ifzqgtimg/appstock/app/newfqkline/get?param=";
    function parseKlineRows(txt, code) {
      var i = txt.indexOf("{");
      if (i < 0) throw new Error("bad kline body");
      var j = JSON.parse(txt.slice(i));
      var d = j && j.data && j.data[code];
      var rows = d && (d.day || d.qfqday || d.hfqday);
      if (!Array.isArray(rows) || rows.length < 20) throw new Error("kline rows short " + code);
      return rows;
    }
    async function loadTurnoverHistory(force) {
      if (TP_LOADING) return;
      if (!force && Date.now() - TP_LAST < 25000) return;
      TP_LOADING = true;
      try {
        var codes = ["sh000001", "sz399001"];
        var txts = await Promise.all(codes.map(function (code) {
          return fetch(KLINE_URL + code + ",day,,,40,qfq&t=" + Date.now(), { cache: "no-store" })
            .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.text(); });
        }));
        var maps = txts.map(function (t, idx) { return parseKlineRows(t, codes[idx]); });
        var byDate = {};
        maps.forEach(function (rows) {
          rows.forEach(function (r) {
            if (!r || !r[0] || r[8] == null) return;
            var amt = +r[8] / 1e4;                 // 腾讯日K成交额单位：万元 -> 亿元
            if (isFinite(amt) && amt > 0) byDate[r[0]] = (byDate[r[0]] || 0) + amt;
          });
        });
        var dates = Object.keys(byDate).sort();
        if (dates.length < 21) throw new Error("turnover history short " + dates.length);
        var lastDate = dates[dates.length - 1];
        var live = liveTotalAmount();
        if (live != null && Math.abs(byDate[lastDate] - live) > Math.max(80, live * 0.05)) {
          throw new Error("turnover sanity " + byDate[lastDate] + " vs " + live);
        }
        TP_HIST = {
          dates: dates,
          amounts: dates.map(function (d) { return +byDate[d].toFixed(2); }),
          updated: Date.now()
        };
        TP_LAST = Date.now();
        window.renderTurnover();
      } catch (e) {
        if (window.console && console.warn) console.warn("[turnover] realtime daily history failed:", e);
      } finally {
        TP_LOADING = false;
      }
    }

    function tsHHMM(ts) {
      try {
        var d = new Date(ts), p = function (n) { return String(n).padStart(2, "0"); };
        return p(d.getHours()) + ":" + p(d.getMinutes());
      } catch (e) { return "--:--"; }
    }

    window.renderTurnover = function () {
      var live = liveTotalAmount();
      var tp = TP_HIST.dates.length ? TP_HIST : null;
      var fallbackHist = (DATA.flowHist && DATA.flowHist.amount) || [];
      var fallbackDates = (DATA.flowHist && DATA.flowHist.dates) || [];
      var today = null, todayDate = "", prevDay = null, prev4 = [], prev19 = [], liveHist = false;
      if (tp) {
        var i;
        todayDate = tp.dates[tp.dates.length - 1];
        if (live == null) live = tp.amounts[tp.amounts.length - 1];
        var pd = [];
        for (i = 0; i < tp.dates.length; i++) {
          if (tp.dates[i] < todayDate) pd.push({ date: tp.dates[i], amount: tp.amounts[i] });
        }
        if (pd.length >= 19) {
          prevDay = pd[pd.length - 1];
          prev4 = pd.slice(-4).map(function (x) { return x.amount; });
          prev19 = pd.slice(-19).map(function (x) { return x.amount; });
          today = live;
          liveHist = today != null;
        }
      }
      if (!liveHist) {
        todayDate = "";
        if (live != null) {
          today = live;
          var yIdx = fallbackHist.length - 1;
          prevDay = { date: fallbackDates[yIdx] || "", amount: fallbackHist[yIdx] };
          prev4 = fallbackHist.slice(-4);
          prev19 = fallbackHist.slice(-19);
        } else {
          today = fallbackHist[fallbackHist.length - 1];
          var yIdx2 = fallbackHist.length - 2;
          prevDay = { date: fallbackDates[yIdx2] || "", amount: fallbackHist[yIdx2] };
          prev4 = fallbackHist.slice(-5, -1);
          prev19 = fallbackHist.slice(-20, -1);
        }
      }
      var yest = prevDay ? prevDay.amount : 0;
      var mdDate = function (d) { d = String(d || ""); return d.length > 5 ? d.slice(5) : d; };
      var yestDate = prevDay ? mdDate(prevDay.date) : "";
      var ma5 = ([].concat(prev4).reduce(function (s, v) { return s + v; }, 0) + today) / 5;
      var ma20 = ([].concat(prev19).reduce(function (s, v) { return s + v; }, 0) + today) / 20;
      var dev = function (v, base) { return base ? (v / base - 1) * 100 : 0; };
      var trading = isTradingTime();
      var clock = liveHist && trading ? baseClock() : null;
      var ybDate = (typeof BASE_YEST !== "undefined" && BASE_YEST && BASE_YEST.date) ? BASE_YEST.date : "";
      var ybAligned = liveHist && !!(prevDay && ybDate === prevDay.date);
      var yb = (clock && ybAligned) ? yBaseAt(clock) : null;

      var row = function (k, v, sub, subCls, vCls) {
        vCls = vCls || "";
        return '<div class="srow"><span class="k">' + k + '</span><span class="v ' + vCls + '">' + v +
          (sub ? '<small class="' + (subCls || "") + '">' + sub + '</small>' : '') + '</span></div>';
      };
      var bar = function (label, v, color) {
        var maxV = Math.max(today, yest, yb || 0, ma20) || 1;
        return '<div class="mbar"><span>' + label + '</span><span class="t"><i style="width:' +
          Math.min(100, v / maxV * 100) + '%;background:' + color + '"></i></span><span class="v">' + fmt(v, 0) + '</span></div>';
      };

      var body =
        row((liveHist || live != null) ? (trading ? "今日累计（实时）" : "今日累计（已收盘）") : "今日累计（沪深）",
          fmt(today) + ' <em style="font-style:normal;font-size:11px;color:var(--muted)">亿</em>', "", "", "") +
        (yb != null
          ? row("昨日同期（" + ybDate.slice(5) + " " + clock + "）", fmt(yb) + " 亿", sgn(dev(today, yb)) + "%", cls(dev(today, yb))) +
            row("较昨日同期", sgn(today - yb) + " 亿", "", "", cls(today - yb))
          : "") +
        row(liveHist ? "昨日全天（" + yestDate + "）" : "昨日全天（" + yestDate + "·快照）",
          fmt(yest) + " 亿", sgn(dev(today, yest)) + "%", cls(dev(today, yest))) +
        row("较昨日全天", sgn(today - yest) + " 亿", "", "", cls(today - yest)) +
        row(liveHist ? "5 日均（含今日）" : "5 日均（含今日）", fmt(ma5) + " 亿", sgn(dev(today, ma5)) + "%", cls(dev(today, ma5))) +
        row(liveHist ? "20 日均（含今日）" : "20 日均（含今日）", fmt(ma20) + " 亿", sgn(dev(today, ma20)) + "%", cls(dev(today, ma20))) +
        '<div class="mbars">' +
        bar("今日", today, MAIN_COLOR) +
        (yb != null ? bar("昨同期", yb, "rgba(139,151,143,.7)") : "") +
        bar("昨日", yest, "rgba(255,255,255,.30)") +
        bar("20日均", ma20, "rgba(97,175,239,.8)") +
        '</div>';
      var tb = document.querySelector("#turnoverBody");
      if (tb) tb.innerHTML = body;

      var foot;
      if (liveHist) {
        var tail = "昨日/5日均/20日均 = 腾讯日K成交额（上证指数+深证成指，沪+深，动态覆盖至 " + yestDate +
          "，今日按最新成交额纳入），每 60 秒自动校准（日线 " + tsHHMM(TP_HIST.updated) + " 更新）。";
        if (trading) {
          foot = "实时口径：上证指数成交额（沪市）+ 深证成指成交额（深市，与深证综指口径一致），合计 " + fmt(today, 0) +
            " 亿，截至 " + (String(LIVE_STATE.asof || "").slice(11, 19) || "--:--") + "；<b>不含北交所</b>。" +
            (yb != null
              ? "「较昨日同期」= 今日累计 ÷ 昨日（" + BASE_YEST.date + "）同一时刻累计 − 1（基准为腾讯分时逐分钟累计，" + clock + " 时昨日 " + fmt(yb, 0) + " 亿）。" + tail
              : "昨日分时基准暂未取到（/api/turnover_base），先按昨日全天对比。" + tail);
        } else {
          foot = "已收盘：上证指数成交额（沪市）+ 深证成指成交额（深市）今日合计 " + fmt(today, 0) +
            " 亿（腾讯实时收盘值），<b>不含北交所</b>；昨日全天（" + yestDate + "）" + fmt(yest, 0) + " 亿。" + tail;
        }
      } else {
        foot = "实时日线接口暂未取到，当前昨日/5日均/20日均取自静态历史快照（最新 " +
          mdDate(fallbackDates[fallbackDates.length - 1] || "12-28") + "，昨日列为 " + yestDate +
          "），<b>非实时数据</b>；今日累计为实时值，页面会自动重试实时接口。";
      }
      var ft = document.querySelector("#turnoverFoot");
      if (ft) ft.innerHTML = foot;
    };

    loadTurnoverHistory(true);
    setInterval(function () { if (!document.hidden) loadTurnoverHistory(false); }, 60000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) loadTurnoverHistory(false); });
  })();

})();
