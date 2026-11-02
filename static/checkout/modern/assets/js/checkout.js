/*!
 * BEpusdt · Modern checkout
 * 依赖：jquery + jquery.qrcode（仅用于生成二维码）
 * 接口：
 *   POST /api/v1/pay/info          { trade_id }                    订单详情 / 状态轮询
 *   POST /api/v1/pay/methods       { trade_id }                    可选币种与网络
 *   POST /api/v1/pay/update-order  { trade_id, currency, network } 确认支付方式
 */
(function () {
    'use strict';

    var ASSET = '/checkout/modern/assets';
    var POLL_MS = 4000;
    var LANG_KEY = 'bep_checkout_lang';

    // 订单状态（app/model/order.go）
    var ST = { WAITING: 1, SUCCESS: 2, EXPIRED: 3, CANCELED: 4, CONFIRMING: 5, FAILED: 6 };

    // 稳定币在各网络上的协议 / 网络类型，帮助用户识别（如 TRC20 / ERC20）
    var PROTO = { tron: 'TRC20', ethereum: 'ERC20', bsc: 'BEP20', solana: 'SPL', ton: 'Jetton', polygon: 'PoS', arbitrum: 'L2', base: 'L2', xlayer: 'L2', aptos: 'FA', plasma: 'L1' };
    var STABLE = { USDT: 1, USDC: 1 };
    // 后台网络名的展示优化（未列出的按后台原样显示）
    var NET_DISPLAY = { bsc: 'BNB Chain', tron: 'TRON', ton: 'TON' };
    var CURRENCY_PRIORITY = ['USDT', 'USDC'];

    var I18N = {
        zh: {
            pageTitle: '收银台',
            secureCheckout: '安全收银台',
            support: '客服',
            orderAmount: '订单金额',
            timeLeft: '剩余支付时间',
            orderName: '订单名称',
            orderId: '商户订单号',
            tradeId: '交易号',
            step1: '选择支付方式',
            step2: '转账付款',
            step3: '链上确认',
            selectTitle: '选择支付方式',
            selectDesc: '选择你要使用的币种和区块链网络',
            nativeCoin: '原生币',
            currency: '币种',
            network: '网络',
            youPay: '预计支付',
            nextStep: '下一步',
            payTitle: '请转账付款',
            reselect: '更换支付方式',
            statusWaiting: '等待付款，到账后将自动确认',
            statusConfirming: '已检测到转账，正在等待区块确认（约 1-3 分钟）',
            scanHint: '使用钱包扫码付款',
            payAmount: '转账金额',
            copy: '复制',
            copied: '已复制',
            address: '收款地址',
            copyAddress: '复制地址',
            notice: '请通过 <b>{net}</b> 网络转入 <b>{coin}</b>，转账金额须与上方<b>完全一致</b>（包括小数位），否则无法自动到账。',
            viewTx: '查看链上交易',
            returnMerchant: '返回商户',
            retry: '刷新重试',
            rate: '1 {coin} ≈ {rate} {fiat}',
            hot: '热门',
            noMethods: '暂无可用的支付方式，请联系商户。',
            toastAmount: '金额已复制',
            toastAddress: '地址已复制',
            toastOrderId: '订单号已复制',
            toastCopyFail: '复制失败，请长按手动复制',
            toastNetwork: '网络异常，请稍后重试',
            successTitle: '支付成功',
            successDesc: '已收到 {amount} {coin}，订单已完成。',
            successDescPlain: '已收到你的付款，订单已完成。',
            expiredTitle: '订单已超时',
            expiredDesc: '支付时间已结束，请返回商户重新下单。如已转账，请联系客服处理。',
            canceledTitle: '订单已取消',
            canceledDesc: '该订单已取消，无法继续付款。如需购买，请重新下单。',
            failedTitle: '交易确认失败',
            failedDesc: '链上交易未能确认，请联系客服处理。',
            errorTitle: '无法加载订单',
            errNotFound: '订单不存在或已失效，请返回商户重新下单。'
        },
        en: {
            pageTitle: 'Checkout',
            secureCheckout: 'Secure checkout',
            support: 'Support',
            orderAmount: 'Order amount',
            timeLeft: 'Time remaining',
            orderName: 'Item',
            orderId: 'Order ID',
            tradeId: 'Trade ID',
            step1: 'Choose method',
            step2: 'Send payment',
            step3: 'Confirmation',
            selectTitle: 'Choose payment method',
            selectDesc: 'Select the coin and blockchain network you want to pay with',
            nativeCoin: 'Native coin',
            currency: 'Coin',
            network: 'Network',
            youPay: 'Estimated',
            nextStep: 'Continue',
            payTitle: 'Send your payment',
            reselect: 'Change method',
            statusWaiting: 'Waiting for payment — it will be detected automatically',
            statusConfirming: 'Payment detected, waiting for block confirmations (about 1–3 min)',
            scanHint: 'Scan with your wallet',
            payAmount: 'Amount',
            copy: 'Copy',
            copied: 'Copied',
            address: 'Deposit address',
            copyAddress: 'Copy address',
            notice: 'Send <b>{coin}</b> on the <b>{net}</b> network only. The amount must match <b>exactly</b> (including decimals), otherwise the payment cannot be matched automatically.',
            viewTx: 'View transaction',
            returnMerchant: 'Back to merchant',
            retry: 'Retry',
            rate: '1 {coin} ≈ {rate} {fiat}',
            hot: 'Popular',
            noMethods: 'No payment methods are available. Please contact the merchant.',
            toastAmount: 'Amount copied',
            toastAddress: 'Address copied',
            toastOrderId: 'Order ID copied',
            toastCopyFail: 'Copy failed, please copy manually',
            toastNetwork: 'Network error, please try again',
            successTitle: 'Payment successful',
            successDesc: 'We received {amount} {coin}. Your order is complete.',
            successDescPlain: 'We received your payment. Your order is complete.',
            expiredTitle: 'Order expired',
            expiredDesc: 'The payment window has closed. Please place a new order. If you already paid, contact support.',
            canceledTitle: 'Order canceled',
            canceledDesc: 'This order has been canceled and can no longer be paid.',
            failedTitle: 'Payment failed',
            failedDesc: 'The transaction could not be confirmed. Please contact support.',
            errorTitle: 'Unable to load order',
            errNotFound: 'This order does not exist or has expired. Please place a new order.'
        }
    };

    var ICONS = {
        success: '<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
        expired: '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
        canceled: '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
        failed: '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
    };
    ICONS.error = ICONS.failed;

    var S = {
        lang: 'zh',
        tradeId: '',
        order: null,
        methods: null,
        networkSort: '',
        cur: '',
        method: null,
        view: 'loading',
        result: null,       // { kind, data, message }
        pollTimer: null,
        cdTimer: null,
        cdKey: '',
        skew: 0,            // 服务器时间 - 本地时间（ms）
        done: false,
        busy: false
    };

    /* ---------------- utils ---------------- */

    function $(id) { return document.getElementById(id); }

    function t(key, vars) {
        var dict = I18N[S.lang] || I18N.zh;
        var s = dict[key] != null ? dict[key] : (I18N.zh[key] != null ? I18N.zh[key] : key);
        if (vars) {
            s = s.replace(/\{(\w+)\}/g, function (_, k) { return vars[k] != null ? vars[k] : ''; });
        }
        return s;
    }

    function esc(v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    // 只允许 http/https 链接，避免 javascript: 之类的跳转
    function safeUrl(u) {
        if (!u) return '';
        try {
            var x = new URL(u, location.href);
            return (x.protocol === 'http:' || x.protocol === 'https:') ? x.href : '';
        } catch (e) { return ''; }
    }

    function groupThousands(v) {
        if (v == null || v === '') return '--';
        var s = String(v);
        if (!/^-?\d+(\.\d+)?$/.test(s)) return s;
        var parts = s.split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return parts.join('.');
    }

    // 法币金额统一保留两位小数（68 -> 68.00），更多位小数则原样保留
    function formatFiat(v) {
        var s = String(v == null ? '' : v);
        if (!/^\d+(\.\d+)?$/.test(s)) return s;
        var dec = (s.split('.')[1] || '').length;
        return dec >= 2 ? s : Number(s).toFixed(2);
    }

    function trimZeros(v) {
        var s = String(v == null ? '' : v);
        if (s.indexOf('.') === -1) return s;
        return s.replace(/0+$/, '').replace(/\.$/, '');
    }

    function formatRate(v) {
        var n = parseFloat(v);
        if (!isFinite(n) || n <= 0) return '';
        return trimZeros(n >= 1 ? n.toFixed(4) : n.toPrecision(4));
    }

    function nowSec() { return Math.floor((Date.now() + S.skew) / 1000); }

    function tokenIcon(c) { return ASSET + '/web3icons/token/' + String(c || '').toUpperCase() + '.svg'; }
    function netIcon(n) { return ASSET + '/web3icons/network/' + String(n || '').toLowerCase() + '.svg'; }

    function netDisplayName(network, fallback) {
        return NET_DISPLAY[String(network || '').toLowerCase()] || fallback || network || '';
    }

    function protoLabel(network, coin) {
        return STABLE[String(coin || '').toUpperCase()] ? (PROTO[String(network || '').toLowerCase()] || '') : '';
    }

    // 带首字母兜底的圆形图标；size 可选 xs / lg / xl
    function coinEl(src, label, size) {
        var span = document.createElement('span');
        span.className = 'coin' + (size ? ' ' + size : '');
        var img = document.createElement('img');
        img.alt = '';
        img.onerror = function () {
            if (img.parentNode) img.parentNode.removeChild(img);
            span.textContent = String(label || '?').charAt(0).toUpperCase();
        };
        img.src = src;
        span.appendChild(img);
        return span;
    }

    function textEl(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        e.textContent = text;
        return e;
    }

    function showToast(msg, type) {
        var el = $('toast');
        el.textContent = msg;
        el.className = 'toast show' + (type ? ' ' + type : '');
        clearTimeout(el._timer);
        el._timer = setTimeout(function () { el.className = 'toast' + (type ? ' ' + type : ''); }, 2600);
    }

    function copyText(text, okKey, btn) {
        if (!text) return;
        var done = function () {
            showToast(t(okKey), 'success');
            if (!btn) return;
            var label = btn.querySelector('[data-i18n]');
            if (label) {
                label.textContent = t('copied');
                clearTimeout(btn._timer);
                btn._timer = setTimeout(function () { label.textContent = t(label.getAttribute('data-i18n')); }, 1500);
            }
        };
        var fallback = function () {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
            document.body.appendChild(ta);
            ta.select();
            ta.setSelectionRange(0, text.length);
            var ok = false;
            try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
            document.body.removeChild(ta);
            if (ok) done(); else showToast(t('toastCopyFail'), 'error');
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(done, fallback);
        } else {
            fallback();
        }
    }

    function api(path, body) {
        return fetch(path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(body)
        }).then(function (r) {
            // 用服务器 Date 头校正本地时钟，倒计时更准
            var d = r.headers.get('Date');
            if (d) {
                var srv = Date.parse(d);
                if (!isNaN(srv)) S.skew = srv - Date.now();
            }
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        }).then(function (res) {
            if (!res || res.status_code !== 200) {
                var err = new Error((res && res.message) || 'request failed');
                err.api = true;
                throw err;
            }
            return res.data;
        });
    }

    function friendlyError(e) {
        if (!e) return t('toastNetwork');
        if (!e.api) return t('toastNetwork');
        if (/order not found/i.test(e.message)) return t('errNotFound');
        return e.message;
    }

    /* ---------------- view helpers ---------------- */

    function show(view) {
        if (S.view !== view) window.scrollTo(0, 0);
        S.view = view;
        $('stageLoading').hidden = view !== 'loading';
        $('stageSelect').hidden = view !== 'select';
        $('stagePay').hidden = view !== 'pay';
        $('stageResult').hidden = view !== 'result';
    }

    function setStep(n) { $('app').setAttribute('data-step', String(n)); }

    // 手机端布局：select = 选择页（完整摘要区）；compact = 付款页和结果页（扫码和地址优先）
    function setLayout(name) { $('app').setAttribute('data-layout', name); }

    function applyI18n() {
        document.documentElement.lang = S.lang === 'zh' ? 'zh-CN' : 'en';
        var nodes = document.querySelectorAll('[data-i18n]');
        for (var i = 0; i < nodes.length; i++) {
            nodes[i].textContent = t(nodes[i].getAttribute('data-i18n'));
        }
        $('langBtn').textContent = S.lang === 'zh' ? 'EN' : '中文';
        updateTitle();
    }

    function updateTitle() {
        var name = S.order && S.order.name;
        document.title = (name ? name + ' · ' : '') + t('pageTitle');
    }

    function renderSummary(d) {
        $('fiatValue').textContent = groupThousands(formatFiat(d.money));
        $('fiatUnit').textContent = d.fiat || '';
        var p = $('productName');
        p.textContent = d.name || '';
        p.hidden = !d.name;
        $('metaName').textContent = d.name || '';
        $('metaNameRow').hidden = !d.name;
        $('orderId').textContent = d.order_id || '--';
        $('tradeIdText').textContent = d.trade_id || S.tradeId || '--';
        var help = $('helpLink');
        var su = safeUrl(d.support_url);
        help.hidden = !su;
        if (su) help.href = su;
        updateTitle();
    }

    /* ---------------- countdown ---------------- */

    function startCountdown(expiredAt, createdAt) {
        expiredAt = parseInt(expiredAt, 10) || 0;
        createdAt = parseInt(createdAt, 10) || 0;
        if (!expiredAt) return;
        var key = expiredAt + ':' + createdAt;
        if (S.cdTimer && S.cdKey === key) return;
        stopCountdown();
        S.cdKey = key;

        var total = Math.max(1, expiredAt - createdAt);
        var box = $('timerBox');
        var bar = $('progressBar');
        var label = $('countdown');

        function pad(n) { return (n < 10 ? '0' : '') + n; }
        function tick() {
            var rem = Math.max(0, expiredAt - nowSec());
            var h = Math.floor(rem / 3600), m = Math.floor((rem % 3600) / 60), s = rem % 60;
            label.textContent = (h > 0 ? pad(h) + ':' : '') + pad(m) + ':' + pad(s);
            var pct = Math.min(1, rem / total);
            bar.style.transform = 'scaleX(' + pct + ')';
            box.classList.toggle('danger', pct <= 0.1 || rem <= 60);
            box.classList.toggle('warn', !(pct <= 0.1 || rem <= 60) && pct <= 0.3);
            if (rem <= 0) {
                stopCountdown();
                onCountdownEnd();
            }
        }
        tick();
        S.cdTimer = setInterval(tick, 1000);
    }

    function stopCountdown() {
        if (S.cdTimer) clearInterval(S.cdTimer);
        S.cdTimer = null;
        S.cdKey = '';
    }

    // 本地倒计时结束：以服务端状态为准，避免已支付却显示超时
    function onCountdownEnd() {
        if (S.done) return;
        api('/api/v1/pay/info', { trade_id: S.tradeId }).then(function (d) {
            S.order = d;
            if (d.status === ST.WAITING) finish('expired', d);
            else handleStatus(d);
        }, function () {
            finish('expired', S.order || {});
        });
    }

    /* ---------------- polling ---------------- */

    function startPolling() {
        if (S.pollTimer || S.done) return;
        S.pollTimer = setInterval(poll, POLL_MS);
    }

    function stopPolling() {
        if (S.pollTimer) clearInterval(S.pollTimer);
        S.pollTimer = null;
    }

    function poll() {
        if (S.done || document.hidden) return;
        api('/api/v1/pay/info', { trade_id: S.tradeId }).then(handleStatus, function () { /* 轮询失败静默重试 */ });
    }

    function handleStatus(d) {
        if (S.done || !d) return;
        switch (d.status) {
            case ST.SUCCESS: finish('success', d); return;
            case ST.EXPIRED: finish('expired', d); return;
            case ST.CANCELED: finish('canceled', d); return;
            case ST.FAILED: finish('failed', d); return;
            case ST.CONFIRMING:
                S.order = d;
                if (S.view !== 'pay' && d.token) enterPay(d);
                setConfirming(true);
                return;
            default:
                // 仍在等待：仅在付款页刷新状态文案
                if (S.view === 'pay') S.order = d;
        }
    }

    function finish(kind, d) {
        S.done = true;
        stopPolling();
        stopCountdown();
        $('timerBox').hidden = true;
        if (kind === 'success') setStep(4);
        if (d) S.order = d;
        showResult(kind, d || {});
    }

    /* ---------------- result ---------------- */

    function showResult(kind, d, message) {
        setLayout('compact');
        S.result = { kind: kind, data: d, message: message };
        var tone = kind === 'success' ? 'success' : (kind === 'canceled' || kind === 'expired' ? 'muted' : 'danger');
        var icon = $('resultIcon');
        icon.setAttribute('data-tone', tone);
        icon.innerHTML = ICONS[kind] || ICONS.error;

        var title = '', desc = '';
        if (kind === 'success') {
            var coin = d.network && d.network.crypto;
            title = t('successTitle');
            desc = d.actual_amount && coin ? t('successDesc', { amount: d.actual_amount, coin: coin }) : t('successDescPlain');
        } else if (kind === 'error') {
            title = t('errorTitle');
            desc = message || t('toastNetwork');
        } else {
            title = t(kind + 'Title');
            desc = t(kind + 'Desc');
        }
        $('resultTitle').textContent = title;
        $('resultDesc').textContent = desc;

        var tx = $('txLink');
        var txUrl = kind === 'success' ? safeUrl(d.trade_url) : '';
        tx.hidden = !txUrl;
        if (txUrl) tx.href = txUrl;

        var btn = $('returnBtn');
        if (kind === 'error') {
            btn.setAttribute('data-i18n', 'retry');
            btn.textContent = t('retry');
            btn.href = location.href;
            btn.hidden = false;
        } else {
            var ret = safeUrl(d.redirect_url);
            btn.setAttribute('data-i18n', 'returnMerchant');
            btn.textContent = t('returnMerchant');
            btn.hidden = !ret;
            if (ret) btn.href = ret;
        }
        show('result');
    }

    /* ---------------- step 1: select ---------------- */

    function enterSelect() {
        setLayout('select');
        setStep(1);
        if (S.methods) {
            show('select');
            renderMethods();
            return;
        }
        show('loading');
        api('/api/v1/pay/methods', { trade_id: S.tradeId }).then(function (data) {
            S.methods = (data && Array.isArray(data.methods)) ? data.methods : [];
            S.networkSort = (data && typeof data.network_sort === 'string') ? data.network_sort : '';
            show('select');
            renderMethods();
        }, function (e) {
            S.methods = null;
            show('select');
            renderMethods(friendlyError(e));
            showToast(friendlyError(e), 'error');
        });
    }

    function currencies() {
        var seen = {}, list = [];
        (S.methods || []).forEach(function (m) {
            if (m && m.currency && !seen[m.currency]) { seen[m.currency] = 1; list.push(m.currency); }
        });
        return list.sort(function (a, b) {
            var ia = CURRENCY_PRIORITY.indexOf(a), ib = CURRENCY_PRIORITY.indexOf(b);
            if (ia === -1) ia = 99;
            if (ib === -1) ib = 99;
            return ia !== ib ? ia - ib : (a < b ? -1 : a > b ? 1 : 0);
        });
    }

    // 按后台「网络排序」配置排序，未配置的保持原顺序排在后面
    function sortByNetwork(list) {
        var cfg = (S.networkSort || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        if (!cfg.length) return list;
        return list.map(function (m, i) {
            var r = cfg.indexOf(String(m.network || '').trim());
            return { m: m, i: i, r: r === -1 ? 1e6 : r };
        }).sort(function (a, b) { return a.r - b.r || a.i - b.i; }).map(function (x) { return x.m; });
    }

    function methodName(m) {
        return m.token_custom_name || netDisplayName(m.network, m.token_net_name);
    }

    function renderMethods(errorMsg) {
        var cs = currencies();
        var empty = $('methodsEmpty');
        $('coinSection').hidden = !cs.length;
        if (!cs.length) {
            empty.textContent = errorMsg || t('noMethods');
            empty.hidden = false;
            S.cur = '';
            S.method = null;
            updateQuote();
            return;
        }
        empty.hidden = true;
        // 默认选中第一个币种
        if (cs.indexOf(S.cur) === -1) {
            S.cur = cs[0];
            S.method = null;
        }
        renderCurrencies(cs);
        renderNetworks();
        updateQuote();
    }

    function renderCurrencies(cs) {
        var box = $('currencyList');
        box.innerHTML = '';
        cs.forEach(function (c) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'chip';
            b.setAttribute('role', 'radio');
            b.setAttribute('aria-checked', c === S.cur ? 'true' : 'false');
            b.appendChild(coinEl(tokenIcon(c), c));
            b.appendChild(textEl('span', '', c));
            b.addEventListener('click', function () {
                if (S.cur === c) return;
                S.cur = c;
                S.method = null;
                renderMethods();
            });
            box.appendChild(b);
        });
    }

    function renderNetworks() {
        var list = sortByNetwork((S.methods || []).filter(function (m) { return m.currency === S.cur; }));
        if (S.method && list.indexOf(S.method) === -1) S.method = null;
        // 默认选中第一个网络（顺序来自后台「网络排序」）
        if (!S.method && list.length) S.method = list[0];

        var box = $('networkList');
        box.innerHTML = '';
        list.forEach(function (m) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'net-item';
            b.setAttribute('role', 'radio');
            b.setAttribute('aria-checked', m === S.method ? 'true' : 'false');

            var name = methodName(m);
            b.appendChild(coinEl(netIcon(m.network), name, 'lg'));

            var info = document.createElement('span');
            info.className = 'net-text';
            var nameRow = textEl('span', 'net-name', name);
            if (m.is_popular) nameRow.appendChild(textEl('span', 'net-badge', t('hot')));
            info.appendChild(nameRow);

            var sub = document.createElement('span');
            sub.className = 'net-sub';
            var proto = protoLabel(m.network, m.currency) || (STABLE[m.currency] ? '' : t('nativeCoin'));
            if (proto) sub.appendChild(textEl('span', '', proto));
            var rate = formatRate(m.exchange_rate);
            if (rate && m.fiat) sub.appendChild(textEl('span', 'net-rate', t('rate', { coin: m.currency, rate: rate, fiat: m.fiat })));
            if (sub.childNodes.length) info.appendChild(sub);
            b.appendChild(info);

            b.appendChild(textEl('span', 'net-amount', m.actual_amount + ' ' + m.currency));
            b.appendChild(textEl('span', 'radio', ''));

            b.addEventListener('click', function () {
                S.method = m;
                var items = box.querySelectorAll('.net-item');
                for (var i = 0; i < items.length; i++) items[i].setAttribute('aria-checked', 'false');
                b.setAttribute('aria-checked', 'true');
                updateQuote();
            });
            box.appendChild(b);
        });
    }

    function updateQuote() {
        var m = S.method;
        $('quoteBox').hidden = !m;
        if (m) $('quoteAmount').textContent = m.actual_amount + ' ' + m.currency;
        $('nextBtn').disabled = !m || S.busy;
    }

    function pathOf(u) {
        try { return new URL(u, location.href).pathname; } catch (e) { return ''; }
    }

    function confirmMethod() {
        var m = S.method;
        if (!m || S.busy) return;
        S.busy = true;
        var btn = $('nextBtn');
        btn.classList.add('loading');
        btn.disabled = true;

        api('/api/v1/pay/update-order', { trade_id: S.tradeId, currency: m.currency, network: m.network })
            .then(function (data) {
                S.methods = null; // 下次重选时重新拉取最新汇率
                var newId = data && data.trade_id;
                if (newId && newId !== S.tradeId) {
                    // 交易号变化时跳到新地址；只取路径，避免反代下协议/域名不一致
                    location.assign(pathOf(data.payment_url) || ('/pay/checkout/' + encodeURIComponent(newId)));
                    return;
                }
                return loadOrder();
            })
            .catch(function (e) { showToast(friendlyError(e), 'error'); })
            .then(function () {
                S.busy = false;
                btn.classList.remove('loading');
                updateQuote();
            });
    }

    /* ---------------- step 2: pay ---------------- */

    function renderAddress(addr) {
        var el = $('payAddress');
        el.innerHTML = '';
        if (!addr) { el.textContent = '--'; return; }
        var segs = String(addr).match(/.{1,4}/g) || [];
        segs.forEach(function (s, i) {
            var span = document.createElement('span');
            span.className = 'seg' + (i === 0 || i === segs.length - 1 ? ' em' : '');
            span.textContent = s;
            el.appendChild(span);
        });
    }

    function renderQr(text, coin) {
        var box = $('qrcode');
        box.innerHTML = '';
        if (text && window.jQuery && jQuery.fn.qrcode) {
            // 2 倍尺寸绘制再由 CSS 缩放，高分屏更清晰
            jQuery(box).qrcode({ text: String(text), width: 400, height: 400 });
        }
        var logo = $('qrLogo');
        var img = $('qrLogoImg');
        logo.hidden = true;
        if (!coin) return;
        img.onload = function () { logo.hidden = false; };
        img.onerror = function () { logo.hidden = true; };
        img.src = tokenIcon(coin);
    }

    function enterPay(d) {
        setLayout('compact');
        var net = d.network || {};
        var coin = net.crypto || '';
        var netName = netDisplayName(net.network, net.name);
        var address = d.token || '';

        show('pay');
        $('payAmountNum').textContent = d.actual_amount || '--';
        $('payAmountUnit').textContent = coin;

        var ni = $('payNetIcon');
        ni.style.display = '';
        ni.onerror = function () { ni.style.display = 'none'; };
        ni.src = netIcon(net.network);
        $('payNetName').textContent = netName || '--';
        $('payNetProto').textContent = protoLabel(net.network, coin);

        renderAddress(address);
        renderQr(address, coin);

        $('noticeText').innerHTML = t('notice', { net: esc(netName), coin: esc(coin) });
        $('reselectBtn').hidden = !d.reselect || d.status !== ST.WAITING;
        setConfirming(d.status === ST.CONFIRMING);
    }

    function setConfirming(on) {
        var bar = $('statusBar');
        var text = $('statusText');
        bar.setAttribute('data-state', on ? 'confirming' : 'waiting');
        text.setAttribute('data-i18n', on ? 'statusConfirming' : 'statusWaiting');
        text.textContent = t(on ? 'statusConfirming' : 'statusWaiting');
        if (on) $('reselectBtn').hidden = true;
        setStep(on ? 3 : 2);
    }

    /* ---------------- boot ---------------- */

    function route(d) {
        S.order = d;
        renderSummary(d);
        switch (d.status) {
            case ST.SUCCESS: finish('success', d); return;
            case ST.EXPIRED: finish('expired', d); return;
            case ST.CANCELED: finish('canceled', d); return;
            case ST.FAILED: finish('failed', d); return;
        }
        startCountdown(d.expired_at, d.created_at);
        if (d.trade_type && d.token) enterPay(d);
        else enterSelect();
        startPolling();
    }

    function loadOrder() {
        return api('/api/v1/pay/info', { trade_id: S.tradeId }).then(route, function (e) {
            if (S.view === 'loading' || !S.order) {
                stopPolling();
                stopCountdown();
                showResult('error', {}, friendlyError(e));
            } else {
                showToast(friendlyError(e), 'error');
            }
        });
    }

    function resolveTradeId() {
        var v = $('app').getAttribute('data-trade-id') || '';
        // 页面未经模板渲染（例如本地直接打开）时，从 URL 末段读取
        if (!v || v.indexOf('{{') !== -1) {
            var parts = location.pathname.split('/').filter(Boolean);
            v = parts.length ? decodeURIComponent(parts[parts.length - 1]) : '';
        }
        return v;
    }

    function detectLang() {
        try {
            var saved = localStorage.getItem(LANG_KEY);
            if (saved === 'zh' || saved === 'en') return saved;
        } catch (e) { /* ignore */ }
        var nav = (navigator.language || navigator.userLanguage || 'zh').toLowerCase();
        return nav.indexOf('zh') === 0 ? 'zh' : 'en';
    }

    function switchLang() {
        S.lang = S.lang === 'zh' ? 'en' : 'zh';
        try { localStorage.setItem(LANG_KEY, S.lang); } catch (e) { /* ignore */ }
        applyI18n();
        if (S.view === 'select') renderMethods();
        else if (S.view === 'pay' && S.order) enterPay(S.order);
        else if (S.view === 'result' && S.result) showResult(S.result.kind, S.result.data, S.result.message);
    }

    function bindEvents() {
        $('langBtn').addEventListener('click', switchLang);
        $('nextBtn').addEventListener('click', confirmMethod);
        $('reselectBtn').addEventListener('click', function () {
            S.method = null;
            enterSelect();
        });
        document.addEventListener('click', function (e) {
            var btn = e.target.closest ? e.target.closest('[data-copy]') : null;
            if (!btn || !S.order) return;
            var k = btn.getAttribute('data-copy');
            if (k === 'amount') copyText(S.order.actual_amount, 'toastAmount', btn);
            else if (k === 'address') copyText(S.order.token, 'toastAddress', btn);
            else if (k === 'orderId') copyText(S.order.order_id, 'toastOrderId', null);
        });
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden) poll();
        });
    }

    function boot() {
        S.lang = detectLang();
        S.tradeId = resolveTradeId();
        applyI18n();
        bindEvents();
        if (!S.tradeId) {
            showResult('error', {}, t('errNotFound'));
            return;
        }
        $('tradeIdText').textContent = S.tradeId;
        loadOrder();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();
