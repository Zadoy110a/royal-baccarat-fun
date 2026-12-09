/**
 * BACCARAT PLAY & WIN — Royal Dragon Edition (100% Free Entertainment)
 * Full UI controller, animated live dealer canvas, 247 Thai dialogues, particles & roadmaps.
 */
(function () {
  const { Shoe, BET_TYPES, handTotal, dealRound, calculatePayouts, buildBigRoad, buildDerivedRoad } =
    window.BaccaratEngine;
  const { pickLine, getAllLines } = window.DealerLines;
  const sound = new window.SoundEngine();

  const STORAGE_KEY = 'royal_dragon_baccarat_v2';
  const INITIAL_BALANCE = 10000;
  const REFILL_AMOUNT = 10000;
  const TOTAL_DIALOGUE_COUNT = getAllLines().length;

  const state = {
    shoe: new Shoe(8),
    balance: INITIAL_BALANCE,
    displayedBalance: INITIAL_BALANCE,
    selectedChip: 100,
    bets: createEmptyBets(),
    betStack: [],
    lastBets: null,
    history: [],
    isDealing: false,
    turbo: false,
    soundEnabled: true,
    commissionMode: 'none', // 'none' (1:1, banker 6 pays 0.5:1) | 'classic' (0.95:1)
    spokenSet: new Set(),
  };

  // DOM References
  const el = {
    viewport: document.getElementById('gameViewport'),
    fxCanvas: document.getElementById('fxCanvas'),
    shoeCount: document.getElementById('shoeCount'),
    btnNewShoe: document.getElementById('btnNewShoe'),
    btnSound: document.getElementById('btnSound'),
    soundIcon: document.getElementById('soundIcon'),
    btnSettings: document.getElementById('btnSettings'),
    btnFullscreen: document.getElementById('btnFullscreen'),
    fullscreenIcon: document.getElementById('fullscreenIcon'),

    dealerWrap: document.getElementById('dealerWrap'),
    dealerCanvas: document.getElementById('dealerCanvas'),
    dealerFallbackImg: document.getElementById('dealerFallbackImg'),
    dealerBubble: document.getElementById('dealerBubble'),
    dealerSpeechText: document.getElementById('dealerSpeechText'),
    speakingWave: document.getElementById('speakingWave'),
    lineCounter: document.getElementById('lineCounter'),

    shoeLeft: document.getElementById('shoeLeft'),
    shoeRight: document.getElementById('shoeRight'),
    shuffleStage: document.getElementById('shuffleStage'),
    shuffleDeckContainer: document.getElementById('shuffleDeckContainer'),
    shuffleBannerText: document.getElementById('shuffleBannerText'),
    shuffle3dCanvas: document.getElementById('shuffle3dCanvas'),
    playerHandBox: document.getElementById('playerHandBox'),
    bankerHandBox: document.getElementById('bankerHandBox'),
    playerScoreBadge: document.getElementById('playerScoreBadge'),
    bankerScoreBadge: document.getElementById('bankerScoreBadge'),
    playerCards: document.getElementById('playerCards'),
    bankerCards: document.getElementById('bankerCards'),

    resultBanner: document.getElementById('resultBanner'),
    resultNatural: document.getElementById('resultNatural'),
    resultTitle: document.getElementById('resultTitle'),
    resultSub: document.getElementById('resultSub'),
    resultPayout: document.getElementById('resultPayout'),

    betZones: Array.from(document.querySelectorAll('.arc-zone')),
    bankerOddsLabel: document.getElementById('bankerOddsLabel'),
    chipButtons: Array.from(document.querySelectorAll('.poker-chip')),

    beadPlate: document.getElementById('beadPlate'),
    bigRoad: document.getElementById('bigRoad'),
    bigEyeRoad: document.getElementById('bigEyeRoad'),
    smallRoad: document.getElementById('smallRoad'),
    cockroachRoad: document.getElementById('cockroachRoad'),
    statP: document.getElementById('statP'),
    statB: document.getElementById('statB'),
    statT: document.getElementById('statT'),
    statTotal: document.getElementById('statTotal'),

    balanceAmount: document.getElementById('balanceAmount'),
    btnRefill: document.getElementById('btnRefill'),
    btnClear: document.getElementById('btnClear'),
    btnRebet: document.getElementById('btnRebet'),
    btnDouble: document.getElementById('btnDouble'),
    btnDockShuffle: document.getElementById('btnDockShuffle'),
    btnDeal: document.getElementById('btnDeal'),
    dealBtnLabel: document.getElementById('dealBtnLabel'),
    totalBetPill: document.getElementById('totalBetPill'),

    flyingLayer: document.getElementById('flyingLayer'),
    toast: document.getElementById('toast'),

    settingsModal: document.getElementById('settingsModal'),
    btnCloseSettings: document.getElementById('btnCloseSettings'),
    btnToggleTurbo: document.getElementById('btnToggleTurbo'),
    btnToggleCommission: document.getElementById('btnToggleCommission'),
    btnModalRefill: document.getElementById('btnModalRefill'),
    btnModalNewShoe: document.getElementById('btnModalNewShoe'),
  };

  let toastTimer = null;
  let idleChatTimer = null;
  let typingToken = 0;
  let balanceAnimRaf = null;
  let dealerRig = null;
  let shuffle3d = null;

  // ===== Utilities =====
  function createEmptyBets() {
    return { playerPair: 0, player: 0, tie: 0, banker: 0, bankerPair: 0 };
  }

  function getTotalBet(betsObj = state.bets) {
    return BET_TYPES.reduce((sum, key) => sum + (betsObj[key] || 0), 0);
  }

  function formatBalance(num) {
    return Number(num).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function formatInt(num) {
    return Number(num).toLocaleString('th-TH', { maximumFractionDigits: 2 });
  }

  function formatCompactChip(n) {
    if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
    if (n >= 10000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
    return Number(n).toLocaleString('en-US');
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function splitGraphemes(text) {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      const seg = new Intl.Segmenter('th', { granularity: 'grapheme' });
      return Array.from(seg.segment(text), (s) => s.segment);
    }
    return Array.from(text);
  }

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 2800);
  }

  function haptic(pattern = 10) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (_) {
      // Ignore unsupported platforms
    }
  }

  function animateBalanceTo(targetVal) {
    cancelAnimationFrame(balanceAnimRaf);
    const startVal = state.displayedBalance;
    const diff = targetVal - startVal;
    if (Math.abs(diff) < 0.01) {
      state.displayedBalance = targetVal;
      el.balanceAmount.textContent = formatBalance(targetVal);
      return;
    }
    const startTime = performance.now();
    const duration = 420;

    function tick(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      state.displayedBalance = startVal + diff * eased;
      el.balanceAmount.textContent = formatBalance(state.displayedBalance);
      if (t < 1) {
        balanceAnimRaf = requestAnimationFrame(tick);
      } else {
        state.displayedBalance = targetVal;
        el.balanceAmount.textContent = formatBalance(targetVal);
      }
    }
    balanceAnimRaf = requestAnimationFrame(tick);
  }

  // ===== Persistence =====
  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          balance: state.balance,
          history: state.history.slice(-140),
          turbo: state.turbo,
          soundEnabled: state.soundEnabled,
          commissionMode: state.commissionMode,
        })
      );
    } catch (_) {
      // Ignore private browsing quota errors
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.balance === 'number' && parsed.balance >= 0) {
        state.balance = parsed.balance;
        state.displayedBalance = parsed.balance;
      }
      if (Array.isArray(parsed.history)) {
        state.history = parsed.history;
      }
      if (typeof parsed.turbo === 'boolean') state.turbo = parsed.turbo;
      if (typeof parsed.soundEnabled === 'boolean') {
        state.soundEnabled = parsed.soundEnabled;
        sound.setEnabled(state.soundEnabled);
      }
      if (parsed.commissionMode === 'classic' || parsed.commissionMode === 'none') {
        state.commissionMode = parsed.commissionMode;
      }
    } catch (_) {
      // Ignore malformed data
    }
  }

  // ===== 60fps WebGL Live2D-Style Dealer Rig =====
  function initDealerRig() {
    if (window.DealerLiveRig) {
      dealerRig = new window.DealerLiveRig(el.dealerCanvas, el.dealerFallbackImg, 'assets/dealer-v2.png?v=2');
    } else {
      el.dealerCanvas.classList.add('hidden');
      el.dealerFallbackImg.classList.remove('hidden');
    }
  }

  function triggerDealerMotion(action, arg) {
    if (!dealerRig) return;
    switch (action) {
      case 'nod':
        dealerRig.triggerNod();
        break;
      case 'giggle':
        dealerRig.triggerGiggle();
        break;
      case 'deal':
        dealerRig.triggerDeal(arg || 'player');
        break;
      case 'shuffle':
        dealerRig.triggerShuffle(arg || 2200);
        break;
      case 'celebrate':
        dealerRig.triggerCelebrate(arg || 1350);
        break;
      default:
        dealerRig.triggerNod();
    }
  }

  // ===== Dealer Speech Bubble (262 Thai Lines — Zero Character Clipping) =====
  async function speakDealer(category, playChime = false) {
    const line = pickLine(category);
    state.spokenSet.add(line);
    el.lineCounter.textContent = `${state.spokenSet.size} / ${TOTAL_DIALOGUE_COUNT}`;

    const myToken = ++typingToken;
    if (dealerRig) dealerRig.setSpeaking(true);
    el.speakingWave.classList.add('active');
    el.dealerBubble.classList.remove('bubble-pop');
    void el.dealerBubble.offsetWidth;
    el.dealerBubble.classList.add('bubble-pop');

    if (playChime) sound.playDealerChime();

    // Grapheme-safe Thai typewriter so vowels and tone marks NEVER detach or drop
    const clusters = splitGraphemes(line);
    el.dealerSpeechText.textContent = '';

    const speedMs = state.turbo ? 10 : 20;
    let built = '';
    for (let i = 0; i < clusters.length; i++) {
      if (myToken !== typingToken) return;
      built += clusters[i];
      el.dealerSpeechText.textContent = built;
      await wait(speedMs);
    }

    if (myToken === typingToken) {
      if (dealerRig) dealerRig.setSpeaking(false);
      el.speakingWave.classList.remove('active');
    }
    resetIdleChatTimer();
  }

  function resetIdleChatTimer() {
    clearTimeout(idleChatTimer);
    idleChatTimer = setTimeout(() => {
      if (!state.isDealing && el.settingsModal.classList.contains('hidden')) {
        triggerDealerMotion('nod');
        speakDealer(Math.random() < 0.5 ? 'chitChat' : 'greeting', false);
      } else {
        resetIdleChatTimer();
      }
    }, 15000);
  }

  // ===== Ambient Golden Embers + Celebration Confetti Canvas =====
  const fxParticles = [];
  const ambientEmbers = [];

  function initFxCanvas() {
    const canvas = el.fxCanvas;
    const ctx = canvas.getContext('2d');

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize);

    // Spawn gentle golden casino embers
    for (let i = 0; i < 34; i++) {
      ambientEmbers.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        r: 1 + Math.random() * 2.2,
        vy: -0.25 - Math.random() * 0.45,
        vx: (Math.random() - 0.5) * 0.35,
        alpha: 0.2 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
      });
    }

    function loop(now) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Ambient embers
      for (const e of ambientEmbers) {
        e.y += e.vy;
        e.x += e.vx + Math.sin(now / 1200 + e.phase) * 0.25;
        if (e.y < -10) {
          e.y = canvas.height + 10;
          e.x = Math.random() * canvas.width;
        }
        const twinkle = 0.55 + 0.45 * Math.sin(now / 500 + e.phase);
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 218, 118, ${e.alpha * twinkle})`;
        ctx.fill();
      }

      // Celebration bursts
      for (let i = fxParticles.length - 1; i >= 0; i--) {
        const p = fxParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.rot += p.vrot;
        p.life -= p.decay;
        if (p.life <= 0) {
          fxParticles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        if (p.shape === 'coin') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * Math.abs(Math.cos(p.rot * 2)), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fff5be';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        }
        ctx.restore();
      }

      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
  }

  function burstCelebration(count = 45, palette = ['#ffe47a', '#f2b134', '#fff7cc', '#ff5964', '#4fa3ff']) {
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.42;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 8.5;
      fxParticles.push({
        x: cx + (Math.random() - 0.5) * 140,
        y: cy + (Math.random() - 0.5) * 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4.2,
        gravity: 0.22,
        size: 5 + Math.random() * 5,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.24,
        life: 1,
        decay: 0.012 + Math.random() * 0.012,
        color: palette[Math.floor(Math.random() * palette.length)],
        shape: Math.random() < 0.45 ? 'coin' : 'confetti',
      });
    }
  }

  function spawnFlyingChip(zoneBtn, amount) {
    const selectedBtn = document.querySelector(`.poker-chip[data-value="${amount}"]`);
    if (!selectedBtn || !zoneBtn) return;

    const from = selectedBtn.getBoundingClientRect();
    const to = zoneBtn.getBoundingClientRect();

    const chip = document.createElement('div');
    chip.className = `flying-chip chip-${amount}`;
    chip.textContent = amount >= 1000 ? '1K' : String(amount);
    chip.style.left = `${from.left + from.width / 2 - 17}px`;
    chip.style.top = `${from.top + from.height / 2 - 17}px`;
    el.flyingLayer.appendChild(chip);

    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);

    requestAnimationFrame(() => {
      chip.style.transform = `translate(${dx}px, ${dy}px) scale(0.75) rotate(320deg)`;
      chip.style.opacity = '0.25';
    });

    setTimeout(() => chip.remove(), 380);
  }

  function spawnFloatingPayout(text) {
    const node = document.createElement('div');
    node.className = 'float-payout';
    node.textContent = text;
    node.style.left = `${window.innerWidth * 0.5}px`;
    node.style.top = `${window.innerHeight * 0.48}px`;
    el.flyingLayer.appendChild(node);
    setTimeout(() => node.remove(), 1550);
  }

  // ===== Betting Logic =====
  function placeBet(zone, zoneBtn) {
    if (state.isDealing) return;
    const amount = state.selectedChip;

    if (state.balance < amount) {
      if (state.balance < 10) {
        showToast('ชิปใกล้หมดแล้ว! กดปุ่ม "+ เติมฟรี" รับเพิ่ม 10,000 ชิปได้เลย');
      } else {
        showToast(`ชิปไม่พอสำหรับเหรียญ ${formatInt(amount)} ลองเลือกชิปที่เล็กลงหรือกดเติมฟรี`);
      }
      return;
    }

    state.balance = Math.round((state.balance - amount) * 100) / 100;
    state.bets[zone] += amount;
    state.betStack.push({ zone, amount });

    sound.playChip();
    haptic(12);
    spawnFlyingChip(zoneBtn, amount);
    animateBalanceTo(state.balance);
    renderBetUI();
    saveState();

    // Dealer reacts warmly to bet placement
    triggerDealerMotion('nod');
    const catMap = {
      player: 'bettingPlayer',
      banker: 'bettingBanker',
      tie: 'bettingTie',
      playerPair: 'bettingPair',
      bankerPair: 'bettingPair',
    };
    speakDealer(catMap[zone] || 'bettingPlayer', false);
  }

  function removeOneChipFromZone(zone) {
    if (state.isDealing || state.bets[zone] <= 0) return;
    const removeAmt = Math.min(state.selectedChip, state.bets[zone]);
    state.bets[zone] -= removeAmt;
    state.balance = Math.round((state.balance + removeAmt) * 100) / 100;
    state.betStack = [];
    for (const z of BET_TYPES) {
      if (state.bets[z] > 0) state.betStack.push({ zone: z, amount: state.bets[z] });
    }
    sound.playChip();
    animateBalanceTo(state.balance);
    renderBetUI();
    saveState();
  }

  function clearBets(silent = false) {
    if (state.isDealing) return;
    const total = getTotalBet();
    if (total === 0) return;
    state.balance = Math.round((state.balance + total) * 100) / 100;
    state.bets = createEmptyBets();
    state.betStack = [];
    if (!silent) {
      sound.playChip();
      showToast('ยกเลิกชิปที่วางไว้และคืนยอดเรียบร้อย');
    }
    animateBalanceTo(state.balance);
    renderBetUI();
    saveState();
  }

  function rebet() {
    if (state.isDealing || !state.lastBets) return;
    const needed = getTotalBet(state.lastBets);
    if (needed === 0) return;

    const currentTotal = getTotalBet();
    if (state.balance + currentTotal < needed) {
      showToast('ชิปไม่พอสำหรับเดิมพันซ้ำ กด "+ เติมฟรี" ได้เลยครับ');
      return;
    }

    if (currentTotal > 0) {
      state.balance = Math.round((state.balance + currentTotal) * 100) / 100;
      state.bets = createEmptyBets();
      state.betStack = [];
    }

    for (const zone of BET_TYPES) {
      const amt = state.lastBets[zone] || 0;
      if (amt > 0) {
        state.balance = Math.round((state.balance - amt) * 100) / 100;
        state.bets[zone] = amt;
        state.betStack.push({ zone, amount: amt });
      }
    }

    sound.playChip();
    triggerDealerMotion('nod');
    animateBalanceTo(state.balance);
    renderBetUI();
    saveState();
    speakDealer('greeting', false);
  }

  function doubleBets() {
    if (state.isDealing) return;
    const currentTotal = getTotalBet();
    if (currentTotal === 0) return;
    if (state.balance < currentTotal) {
      showToast('ชิปไม่พอสำหรับคูณสอง กด "+ เติมฟรี" ได้ตลอดเลย');
      return;
    }

    for (const zone of BET_TYPES) {
      const amt = state.bets[zone];
      if (amt > 0) {
        state.balance = Math.round((state.balance - amt) * 100) / 100;
        state.bets[zone] += amt;
        state.betStack.push({ zone, amount: amt });
      }
    }

    sound.playChip();
    triggerDealerMotion('nod');
    animateBalanceTo(state.balance);
    renderBetUI();
    saveState();
  }

  function refillChips() {
    state.balance = Math.round((state.balance + REFILL_AMOUNT) * 100) / 100;
    sound.playWin(false);
    burstCelebration(24, ['#ffe47a', '#f2b134', '#fff7cc']);
    animateBalanceTo(state.balance);
    renderBetUI();
    saveState();
    showToast(`เติมชิปเล่นฟรี +${formatInt(REFILL_AMOUNT)} เรียบร้อย!`);
    triggerDealerMotion('celebrate', 900);
    speakDealer('greeting', true);
  }

  /**
   * 6-Act AAA 3D GPU WebGL Card Shuffle Choreography (52 Real Bendable 3D Cards + Additive Gold Sparks)
   * Automatically falls back to CSS 3D cards only if WebGL is unavailable.
   */
  async function runShuffleAnimation(announce = true) {
    const stage = el.shuffleStage;
    const banner = el.shuffleBannerText;

    const actLabels = {
      summon: '✨ อัญเชิญไพ่ 8 สำรับ (416 ใบ)',
      riffle: '🃏 กรีดไพ่ริฟเฟิลประสาน 3 มิติ...',
      bridge: '👑 สะพานน้ำตกสีทอง (Waterfall Bridge)',
      spiral: '🐉 เกลียวมังกรทอง 360° (Dragon Spiral)',
      cut: '⚡ ตัดไพ่จัดกองระดับ VIP!',
      toShoes: '💎 บรรจุลงขอนคริสตัลเรียบร้อย!',
    };

    if (shuffle3d && shuffle3d.ready) {
      if (stage) stage.classList.remove('hidden');
      if (banner) banner.textContent = actLabels.summon;
      if (announce) speakDealer('shuffling', false);

      const durMs = state.turbo ? 2400 : 4300;
      triggerDealerMotion('shuffle', durMs);

      await shuffle3d.play({
        turbo: state.turbo,
        onAct: (act) => {
          if (banner && actLabels[act]) banner.textContent = actLabels[act];
          sound.playShuffleAct(act, state.turbo);
          if (act === 'summon' || act === 'toShoes') {
            flashShoe('player');
            flashShoe('banker');
          }
          if (act === 'spiral') {
            triggerDealerMotion('celebrate', state.turbo ? 700 : 1200);
          }
          if (act === 'cut') {
            burstCelebration(34, ['#ffe885', '#fff8d4', '#f2b134']);
          }
        },
      });

      if (stage) stage.classList.add('hidden');
      return;
    }

    // Fallback CSS 3D shuffle if WebGL is disabled
    const container = el.shuffleDeckContainer;
    if (!stage || !container) return;
    const speed = state.turbo ? 0.55 : 1;
    const cardCount = 18;
    container.innerHTML = '';
    const cards = [];
    for (let i = 0; i < cardCount; i++) {
      const c = document.createElement('div');
      c.className = `shuffle-card ${i % 2 === 0 ? 'red-s' : 'blue-s'}`;
      c.style.zIndex = String(i + 1);
      c.style.transform = `translate3d(0px, ${-i * 0.9}px, 0px)`;
      container.appendChild(c);
      cards.push(c);
    }
    stage.classList.remove('hidden');
    triggerDealerMotion('shuffle', Math.round(2000 * speed));
    sound.playShuffleAct('riffle', state.turbo);
    if (announce) speakDealer('shuffling', false);
    await wait(Math.round(900 * speed));
    flashShoe('player');
    flashShoe('banker');
    stage.classList.add('hidden');
    container.innerHTML = '';
  }

  async function resetShoeManual() {
    if (state.isDealing) return;
    state.isDealing = true;
    setControlsDisabled(true);
    clearTableVisuals();

    state.shoe.reset();
    state.history = [];
    renderShoe();
    renderRoadmaps();
    saveState();

    await runShuffleAnimation(true);

    showToast('สับไพ่ขอนใหม่ 8 สำรับ (416 ใบ) เรียบร้อยพร้อมแจกแล้ว!');
    state.isDealing = false;
    setControlsDisabled(false);
  }

  // ===== Card Visuals & Round Choreography =====
  function createCardElement(card, backColor, fromX, fromY) {
    const wrapper = document.createElement('div');
    wrapper.className = 'playing-card';
    wrapper.style.setProperty('--from-x', `${fromX}px`);
    wrapper.style.setProperty('--from-y', `${fromY}px`);
    const isCourt = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';
    const centerHtml = isCourt
      ? `<div class="card-center-court"><span class="court-crown">♛</span><span class="court-suit">${card.symbol}</span></div>`
      : `<div class="card-center-suit">${card.symbol}</div>`;
    wrapper.innerHTML = `
      <div class="card-face card-front ${card.color}">
        <div class="card-inner-frame"></div>
        <div class="card-corner top">
          <span class="card-rank">${card.rank}</span>
          <span class="card-suit-sm">${card.symbol}</span>
        </div>
        ${centerHtml}
        <div class="card-corner bottom">
          <span class="card-rank">${card.rank}</span>
          <span class="card-suit-sm">${card.symbol}</span>
        </div>
      </div>
      <div class="card-face card-back ${backColor}-back"></div>
    `;
    return wrapper;
  }

  function clearTableVisuals() {
    [el.playerCards, el.bankerCards].forEach((row) => {
      row.querySelectorAll('.card-slot').forEach((slot) => {
        slot.innerHTML = '';
        slot.classList.remove('has-card');
      });
    });

    el.playerScoreBadge.textContent = '–';
    el.bankerScoreBadge.textContent = '–';
    el.playerScoreBadge.className = 'felt-score';
    el.bankerScoreBadge.className = 'felt-score';

    el.playerHandBox.classList.remove('winner-glow', 'tie-glow');
    el.bankerHandBox.classList.remove('winner-glow', 'tie-glow');
    el.betZones.forEach((z) => z.classList.remove('zone-win'));

    el.resultBanner.classList.add('hidden');
    el.resultBanner.className = 'result-banner hidden';
  }

  function updateScoreBadge(side, score) {
    const badge = side === 'player' ? el.playerScoreBadge : el.bankerScoreBadge;
    badge.textContent = String(score);
    badge.classList.add(side === 'player' ? 'active-p' : 'active-b');
    badge.classList.remove('pop');
    void badge.offsetWidth;
    badge.classList.add('pop');
    setTimeout(() => badge.classList.remove('pop'), 260);
  }

  function flashShoe(side) {
    const shoeEl = side === 'player' ? el.shoeLeft : el.shoeRight;
    if (!shoeEl) return;
    shoeEl.classList.add('drawing');
    setTimeout(() => shoeEl.classList.remove('drawing'), 360);
  }

  async function startDeal() {
    if (state.isDealing) return;

    const currentBets = { ...state.bets };
    const totalBet = getTotalBet(currentBets);
    if (totalBet > 0) {
      state.lastBets = { ...currentBets };
    }

    state.isDealing = true;
    setControlsDisabled(true);
    el.dealBtnLabel.textContent = 'กำลังแจกไพ่...';
    clearTableVisuals();

    const round = dealRound(state.shoe);
    if (round.reshuffled) {
      showToast('ไพ่ใกล้หมดขอน — ดีลเลอร์กำลังสับไพ่ 8 สำรับใหม่!');
      await runShuffleAnimation(true);
    }

    renderShoe();
    speakDealer('dealing', false);

    const stepDelay = state.turbo ? 170 : 440;
    const flipDelay = state.turbo ? 85 : 210;

    const shownPlayer = [];
    const shownBanker = [];

    for (let i = 0; i < round.dealSequence.length; i++) {
      const step = round.dealSequence[i];
      const container = step.target === 'player' ? el.playerCards : el.bankerCards;
      const slot = container.querySelector(`.card-slot[data-slot="${step.index}"]`);
      if (!slot) continue;

      // Announce 3rd card draw right before the 5th card
      if (i === 4) {
        speakDealer('thirdCard', false);
      }

      const backColor = step.target === 'player' ? 'blue' : 'red';
      const shoeEl = step.target === 'player' ? el.shoeLeft : el.shoeRight;
      const tRect = slot.getBoundingClientRect();

      // Stage 1: Slide card visually from Acrylic Shoe into Dealer's outstretched animated hand!
      flashShoe(step.target);
      triggerDealerMotion('deal', step.target);
      sound.playCardSlide();

      const palm = dealerRig
        ? dealerRig.getPalmViewportPoint()
        : { x: window.innerWidth * 0.48, y: window.innerHeight * 0.34 };

      if (!state.turbo && shoeEl && shoeEl.offsetParent !== null) {
        const sRect = shoeEl.getBoundingClientRect();
        const fly = document.createElement('div');
        fly.className = `flying-deal-card ${backColor}-back`;
        fly.style.left = `${sRect.left + sRect.width / 2 - 31}px`;
        fly.style.top = `${sRect.top + sRect.height / 2 - 44}px`;
        fly.style.transform = 'scale(0.65) rotate(-14deg)';
        el.flyingLayer.appendChild(fly);

        const toPalmX = palm.x - (sRect.left + sRect.width / 2);
        const toPalmY = palm.y - (sRect.top + sRect.height / 2);
        requestAnimationFrame(() => {
          fly.style.transform = `translate(${toPalmX}px, ${toPalmY}px) scale(0.86) rotate(${step.target === 'player' ? -10 : 10}deg)`;
        });
        await wait(165);
        fly.remove();
      }

      // Stage 2: Launch card smoothly from Dealer's moving palm into Player / Banker table slot & 3D flip
      const fromX = Math.round(palm.x - (tRect.left + tRect.width / 2));
      const fromY = Math.round(palm.y - (tRect.top + tRect.height / 2));

      const cardEl = createCardElement(step.card, backColor, fromX, fromY);
      slot.innerHTML = '';
      slot.appendChild(cardEl);
      slot.classList.add('has-card');

      requestAnimationFrame(() => {
        cardEl.classList.add('dealt');
      });

      await wait(flipDelay);

      cardEl.classList.add('flipped');
      if (step.target === 'player') {
        shownPlayer.push(step.card);
        updateScoreBadge('player', handTotal(shownPlayer));
      } else {
        shownBanker.push(step.card);
        updateScoreBadge('banker', handTotal(shownBanker));
      }

      const pauseBeforeThird = i === 3 && round.dealSequence.length > 4;
      await wait(pauseBeforeThird ? stepDelay * 1.25 : stepDelay);
    }

    // Calculate payouts
    const payoutResult = calculatePayouts(currentBets, round, state.commissionMode);
    state.balance = Math.round((state.balance + payoutResult.totalReturned) * 100) / 100;

    state.history.push({
      winner: round.winner,
      playerScore: round.playerScore,
      bankerScore: round.bankerScore,
      playerPair: round.playerPair,
      bankerPair: round.bankerPair,
    });

    showOutcomeBanner(round, payoutResult);
    highlightWinners(round);
    animateBalanceTo(state.balance);

    // Choose dealer celebration & dialogue context
    const wonPair =
      (round.playerPair && currentBets.playerPair > 0) ||
      (round.bankerPair && currentBets.bankerPair > 0);
    const isBigWin = payoutResult.netProfit > 0 && payoutResult.netProfit >= Math.max(500, totalBet * 1.5);

    if (totalBet > 0 && payoutResult.netProfit > 0) {
      sound.playWin(round.isNatural || isBigWin || wonPair);
      haptic(isBigWin || round.isNatural ? [25, 40, 35] : 20);
      burstCelebration(isBigWin || round.isNatural ? 65 : 36);
      spawnFloatingPayout(`+${formatInt(payoutResult.netProfit)} ชิป!`);
      triggerDealerMotion('celebrate', 1350);

      if (wonPair) speakDealer('pair', false);
      else if (isBigWin) speakDealer('bigWin', false);
      else if (round.isNatural) speakDealer('natural', false);
      else if (round.winner === 'tie') speakDealer('tie', false);
      else speakDealer(round.winner === 'player' ? 'playerWin' : 'bankerWin', false);
    } else if (totalBet > 0 && payoutResult.netProfit === 0) {
      sound.playPush();
      triggerDealerMotion('nod');
      speakDealer('tie', false);
    } else if (totalBet > 0 && payoutResult.netProfit < 0) {
      sound.playLose();
      triggerDealerMotion('nod');
      speakDealer(Math.random() < 0.65 ? 'lossEncourage' : (round.winner === 'player' ? 'playerWin' : 'bankerWin'), false);
    } else {
      // Free-watch round
      sound.playPush();
      if (round.isNatural) {
        burstCelebration(28);
        triggerDealerMotion('celebrate', 1100);
        speakDealer('natural', false);
      } else if (round.playerPair || round.bankerPair) {
        speakDealer('pair', false);
      } else {
        speakDealer(round.winner === 'tie' ? 'tie' : round.winner === 'player' ? 'playerWin' : 'bankerWin', false);
      }
    }

    // Clear mat bets for next hand
    state.bets = createEmptyBets();
    state.betStack = [];

    renderShoe();
    renderRoadmaps();
    renderBetUI();
    saveState();

    state.isDealing = false;
    el.dealBtnLabel.textContent = 'เริ่มเดิมพัน';
    setControlsDisabled(false);

    if (state.balance < 10) {
      showToast('ชิปหมดแล้ว! กด "+ เติมฟรี" เพื่อรับเพิ่ม 10,000 ชิปเล่นฟรีได้เลย');
    }
  }

  function showOutcomeBanner(round, payoutResult) {
    el.resultBanner.classList.remove('hidden', 'win-player', 'win-banker', 'win-tie');
    const titleMap = {
      player: 'PLAYER ชนะ!',
      banker: 'BANKER ชนะ!',
      tie: 'เสมอ (TIE)!',
    };
    const clsMap = {
      player: 'win-player',
      banker: 'win-banker',
      tie: 'win-tie',
    };

    el.resultBanner.classList.add(clsMap[round.winner]);
    el.resultTitle.textContent = titleMap[round.winner];

    if (round.isNatural) {
      const natScore = Math.max(round.playerScore, round.bankerScore);
      el.resultNatural.textContent = `ป๊อก ${natScore} • NATURAL`;
      el.resultNatural.classList.remove('hidden');
    } else {
      el.resultNatural.classList.add('hidden');
    }

    const pairs = [];
    if (round.playerPair) pairs.push('คู่ผู้เล่น');
    if (round.bankerPair) pairs.push('คู่เจ้ามือ');
    const pairText = pairs.length ? ` • ${pairs.join(' & ')}` : '';
    el.resultSub.textContent = `ผู้เล่น ${round.playerScore} แต้ม : เจ้ามือ ${round.bankerScore} แต้ม${pairText}`;

    el.resultPayout.className = 'result-payout';
    if (payoutResult.totalBet === 0) {
      el.resultPayout.textContent = 'โหมดดูไพ่ฟรี (ไม่ได้วางชิป)';
      el.resultPayout.classList.add('neutral');
    } else if (payoutResult.netProfit > 0) {
      el.resultPayout.textContent = `รับคืน ${formatInt(payoutResult.totalReturned)} (+${formatInt(payoutResult.netProfit)})`;
    } else if (payoutResult.netProfit === 0) {
      el.resultPayout.textContent = `เสมอ • คืนชิป ${formatInt(payoutResult.totalReturned)}`;
      el.resultPayout.classList.add('neutral');
    } else {
      el.resultPayout.textContent = `เสียชิป ${formatInt(Math.abs(payoutResult.netProfit))}`;
      el.resultPayout.classList.add('negative');
    }
  }

  function highlightWinners(round) {
    if (round.winner === 'player') {
      el.playerHandBox.classList.add('winner-glow');
      document.querySelector('.arc-zone[data-bet="player"]')?.classList.add('zone-win');
    } else if (round.winner === 'banker') {
      el.bankerHandBox.classList.add('winner-glow');
      document.querySelector('.arc-zone[data-bet="banker"]')?.classList.add('zone-win');
    } else {
      el.playerHandBox.classList.add('tie-glow');
      el.bankerHandBox.classList.add('tie-glow');
      document.querySelector('.arc-zone[data-bet="tie"]')?.classList.add('zone-win');
    }
    if (round.playerPair) {
      document.querySelector('.arc-zone[data-bet="playerPair"]')?.classList.add('zone-win');
    }
    if (round.bankerPair) {
      document.querySelector('.arc-zone[data-bet="bankerPair"]')?.classList.add('zone-win');
    }
  }

  // ===== UI Renderers =====
  function renderShoe() {
    el.shoeCount.textContent = `${state.shoe.remaining()}/${state.shoe.totalCards}`;
  }

  function renderBetUI() {
    const totalBet = getTotalBet();
    el.totalBetPill.textContent = totalBet > 0 ? `วางชิปรวม ${formatInt(totalBet)}` : 'กดเพื่อดูไพ่ฟรี';

    for (const zone of BET_TYPES) {
      const anchor = document.getElementById(`chips-${zone}`);
      if (!anchor) continue;
      const amt = state.bets[zone];
      if (amt > 0) {
        const layers = Math.min(6, Math.max(1, Math.ceil(Math.log10(amt + 1) * 1.6)));
        const chipColorClass =
          amt >= 1000 ? 'c-gold' : amt >= 500 ? 'c-red' : amt >= 100 ? 'c-purple' : amt >= 50 ? 'c-green' : 'c-blue';
        let discsHtml = '';
        for (let i = 0; i < layers; i++) {
          discsHtml += `<span class="stack-disc ${chipColorClass}" style="--idx:${i}"></span>`;
        }
        anchor.innerHTML = `
          <div class="bet-chip-stack">
            <div class="physical-chip-pile" style="height:${14 + layers * 3}px">${discsHtml}</div>
            <span class="bet-chip-amount">${formatCompactChip(amt)}</span>
          </div>
        `;
      } else {
        anchor.innerHTML = '';
      }
    }

    if (!state.isDealing) {
      el.btnClear.disabled = totalBet === 0;
      el.btnDouble.disabled = totalBet === 0 || state.balance < totalBet;
      el.btnRebet.disabled = !state.lastBets || getTotalBet(state.lastBets) === 0;
    }
  }

  function setControlsDisabled(disabled) {
    el.betZones.forEach((btn) => { btn.disabled = disabled; });
    el.btnDeal.disabled = disabled;
    el.btnNewShoe.disabled = disabled;
    if (el.btnDockShuffle) el.btnDockShuffle.disabled = disabled;
    if (disabled) {
      el.btnClear.disabled = true;
      el.btnRebet.disabled = true;
      el.btnDouble.disabled = true;
    } else {
      renderBetUI();
    }
  }

  function renderDerivedGrid(container, derivedObj, styleType, minCols) {
    const cols = Math.max(minCols, derivedObj.maxCol + 2);
    container.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < derivedObj.rows; r++) {
        const cell = document.createElement('div');
        cell.className = 'd-cell';
        const color = derivedObj.grid.get(`${c},${r}`);
        if (color) {
          const mark = document.createElement('span');
          mark.className = `${styleType} ${color}`;
          cell.appendChild(mark);
        }
        frag.appendChild(cell);
      }
    }
    container.appendChild(frag);
    container.scrollLeft = container.scrollWidth;
  }

  function renderRoadmaps() {
    const h = state.history;
    const pCount = h.filter((x) => x.winner === 'player').length;
    const bCount = h.filter((x) => x.winner === 'banker').length;
    const tCount = h.filter((x) => x.winner === 'tie').length;

    el.statP.textContent = pCount;
    el.statB.textContent = bCount;
    el.statT.textContent = tCount;
    el.statTotal.textContent = h.length;

    // 1. Bead Plate (6 rows)
    const beadCols = Math.max(18, Math.ceil(h.length / 6) + 2);
    el.beadPlate.innerHTML = '';
    const beadFrag = document.createDocumentFragment();
    for (let c = 0; c < beadCols; c++) {
      for (let r = 0; r < 6; r++) {
        const idx = c * 6 + r;
        const cell = document.createElement('div');
        cell.className = 'road-cell';
        const item = h[idx];
        if (item) {
          const dot = document.createElement('span');
          dot.className = `bead-dot ${item.winner}`;
          dot.textContent = item.winner === 'player' ? 'P' : item.winner === 'banker' ? 'B' : 'T';
          dot.title = `ตาที่ ${idx + 1}: ผู้เล่น ${item.playerScore} - เจ้ามือ ${item.bankerScore}`;
          cell.appendChild(dot);
          if (item.playerPair) {
            const pp = document.createElement('span');
            pp.className = 'pair-dot pp';
            cell.appendChild(pp);
          }
          if (item.bankerPair) {
            const bp = document.createElement('span');
            bp.className = 'pair-dot bp';
            cell.appendChild(bp);
          }
        }
        beadFrag.appendChild(cell);
      }
    }
    el.beadPlate.appendChild(beadFrag);
    el.beadPlate.scrollLeft = el.beadPlate.scrollWidth;

    // 2. Big Road
    const big = buildBigRoad(h, 6);
    const bigCols = Math.max(22, big.maxCol + 2);
    el.bigRoad.innerHTML = '';
    const bigFrag = document.createDocumentFragment();
    for (let c = 0; c < bigCols; c++) {
      for (let r = 0; r < big.rows; r++) {
        const cell = document.createElement('div');
        cell.className = 'road-cell';
        const data = big.grid.get(`${c},${r}`);
        if (data) {
          const ring = document.createElement('span');
          ring.className = `bigroad-ring ${data.winner}`;
          if (data.ties > 0) {
            const slash = document.createElement('span');
            slash.className = 'tie-slash';
            ring.appendChild(slash);
            if (data.ties > 1) {
              const cnt = document.createElement('span');
              cnt.className = 'tie-count';
              cnt.textContent = String(data.ties);
              ring.appendChild(cnt);
            }
          }
          cell.appendChild(ring);
          if (data.playerPair) {
            const pp = document.createElement('span');
            pp.className = 'pair-dot pp';
            cell.appendChild(pp);
          }
          if (data.bankerPair) {
            const bp = document.createElement('span');
            bp.className = 'pair-dot bp';
            cell.appendChild(bp);
          }
        }
        bigFrag.appendChild(cell);
      }
    }
    el.bigRoad.appendChild(bigFrag);
    el.bigRoad.scrollLeft = el.bigRoad.scrollWidth;

    // 3. Derived Roads (Big Eye Boy, Small Road, Cockroach Pig) — full-bleed grid width
    const bigEye = buildDerivedRoad(big.logicalColumns, 1, 6);
    const small = buildDerivedRoad(big.logicalColumns, 2, 6);
    const cockroach = buildDerivedRoad(big.logicalColumns, 3, 6);

    renderDerivedGrid(el.bigEyeRoad, bigEye, 'd-ring', 52);
    renderDerivedGrid(el.smallRoad, small, 'd-solid', 26);
    renderDerivedGrid(el.cockroachRoad, cockroach, 'd-slash', 26);
  }

  function renderSettingsUI() {
    el.soundIcon.textContent = state.soundEnabled ? '🔊' : '🔇';
    el.btnSound.classList.toggle('active', state.soundEnabled);

    el.btnToggleTurbo.textContent = state.turbo ? 'เทอร์โบ (แจกไว)' : 'ปกติ';
    el.btnToggleTurbo.classList.toggle('active', state.turbo);

    const isNoComm = state.commissionMode === 'none';
    el.btnToggleCommission.textContent = isNoComm ? '1:1 (ไม่มีค่าคอม)' : '0.95:1 (คลาสสิก)';
    el.btnToggleCommission.classList.toggle('active', isNoComm);
    el.bankerOddsLabel.textContent = isNoComm ? '1 : 1' : '0.95 : 1';
  }

  function toggleFullscreen() {
    sound.playClick();
    const doc = document;
    const root = document.documentElement;
    const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
    if (!fsEl) {
      const req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (req) {
        Promise.resolve(req.call(root)).catch(() => {
          showToast('บนมือถือ iOS กดปุ่มแชร์ → "เพิ่มไปยังหน้าจอโฮม" เพื่อเล่นเต็มจอได้ครับ');
        });
      } else {
        showToast('บนมือถือ iOS กดปุ่มแชร์ → "เพิ่มไปยังหน้าจอโฮม" เพื่อเล่นเต็มจอได้ครับ');
      }
    } else {
      const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
      if (exit) Promise.resolve(exit.call(doc)).catch(() => {});
    }
  }

  // ===== Event Bindings =====
  function bindEvents() {
    // Unlock iOS / Android Web Audio on first touch/pointer gesture
    const unlockAudioOnce = () => {
      if (sound && sound._ensureContext) sound._ensureContext();
      window.removeEventListener('touchstart', unlockAudioOnce);
      window.removeEventListener('pointerdown', unlockAudioOnce);
    };
    window.addEventListener('touchstart', unlockAudioOnce, { passive: true });
    window.addEventListener('pointerdown', unlockAudioOnce, { passive: true });

    // Chips
    el.chipButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        el.chipButtons.forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        state.selectedChip = Number(btn.dataset.value);
        sound.playChip();
        haptic(8);
      });
    });

    // 5 Betting Zones (Tap/Click = place chip, Right-Click or Touch Long-Press = remove chip)
    el.betZones.forEach((zoneBtn) => {
      const zone = zoneBtn.dataset.bet;
      let longPressTimer = null;
      let longPressFired = false;

      zoneBtn.addEventListener('touchstart', () => {
        longPressFired = false;
        longPressTimer = setTimeout(() => {
          if (state.bets[zone] > 0) {
            longPressFired = true;
            removeOneChipFromZone(zone);
            haptic(22);
            showToast('ถอนชิปออก 1 เหรียญ (กดค้าง)');
          }
        }, 480);
      }, { passive: true });

      const cancelLongPress = () => {
        clearTimeout(longPressTimer);
      };
      zoneBtn.addEventListener('touchend', cancelLongPress, { passive: true });
      zoneBtn.addEventListener('touchmove', cancelLongPress, { passive: true });
      zoneBtn.addEventListener('touchcancel', cancelLongPress, { passive: true });

      zoneBtn.addEventListener('click', () => {
        if (longPressFired) {
          longPressFired = false;
          return;
        }
        placeBet(zone, zoneBtn);
      });
      zoneBtn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        removeOneChipFromZone(zone);
      });
    });

    // Interactive Dealer Click -> Giggle & Fresh Dialogue
    el.dealerWrap.addEventListener('click', () => {
      if (state.isDealing) return;
      triggerDealerMotion('giggle');
      speakDealer('chitChat', true);
    });

    // Dock Controls
    el.btnClear.addEventListener('click', () => clearBets(false));
    el.btnRebet.addEventListener('click', rebet);
    el.btnDouble.addEventListener('click', doubleBets);
    if (el.btnDockShuffle) el.btnDockShuffle.addEventListener('click', resetShoeManual);
    el.btnDeal.addEventListener('click', startDeal);
    el.btnRefill.addEventListener('click', refillChips);
    el.btnNewShoe.addEventListener('click', resetShoeManual);

    // Top-Right Round Gold Buttons
    el.btnSound.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      sound.setEnabled(state.soundEnabled);
      if (state.soundEnabled) sound.playClick();
      renderSettingsUI();
      saveState();
      showToast(state.soundEnabled ? 'เปิดเสียงเอฟเฟกต์แล้ว' : 'ปิดเสียงแล้ว');
    });

    el.btnSettings.addEventListener('click', () => {
      sound.playClick();
      el.settingsModal.classList.remove('hidden');
    });

    el.btnFullscreen.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', () => {
      const isFs = Boolean(document.fullscreenElement);
      el.btnFullscreen.classList.toggle('active', isFs);
      el.fullscreenIcon.textContent = isFs ? '🗗' : '⛶';
    });

    // Settings Modal Controls
    el.btnCloseSettings.addEventListener('click', () => {
      sound.playClick();
      el.settingsModal.classList.add('hidden');
    });
    el.settingsModal.addEventListener('click', (e) => {
      if (e.target === el.settingsModal) el.settingsModal.classList.add('hidden');
    });

    el.btnToggleTurbo.addEventListener('click', () => {
      state.turbo = !state.turbo;
      sound.playClick();
      renderSettingsUI();
      saveState();
      showToast(state.turbo ? 'เปิดโหมดเทอร์โบ (แจกไพ่เร็ว)' : 'สลับเป็นความเร็วปกติ');
    });

    el.btnToggleCommission.addEventListener('click', () => {
      state.commissionMode = state.commissionMode === 'none' ? 'classic' : 'none';
      sound.playClick();
      renderSettingsUI();
      saveState();
      showToast(
        state.commissionMode === 'none'
          ? 'เปลี่ยนเป็นกติกาไม่มีค่าคอม (เจ้ามือจ่าย 1:1 / 6 แต้มจ่ายครึ่ง)'
          : 'เปลี่ยนเป็นกติกาคลาสสิก (เจ้ามือจ่าย 0.95:1)'
      );
    });

    el.btnModalRefill.addEventListener('click', () => {
      refillChips();
      el.settingsModal.classList.add('hidden');
    });

    el.btnModalNewShoe.addEventListener('click', () => {
      resetShoeManual();
      el.settingsModal.classList.add('hidden');
    });

    // Keyboard Shortcuts
    document.addEventListener('keydown', (e) => {
      if (!el.settingsModal.classList.contains('hidden')) {
        if (e.key === 'Escape') el.settingsModal.classList.add('hidden');
        return;
      }
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        startDeal();
      } else if (e.key.toLowerCase() === 'r') {
        rebet();
      } else if (e.key.toLowerCase() === 'c') {
        clearBets(false);
      } else if (e.key.toLowerCase() === 's') {
        resetShoeManual();
      }
    });
  }

  // ===== Auto-Fit Entire Stage Inside Single Viewport (Desktop & Tablets; Native Scroll on Small Phones) =====
  function fitStageToViewport() {
    const stage = document.querySelector('.stage-container');
    if (!stage) return;
    if (window.innerWidth <= 760 || window.innerHeight <= 520) {
      stage.style.transform = '';
      stage.style.width = '';
      return;
    }
    stage.style.transform = '';
    const availH = window.innerHeight - 6;
    const naturalH = stage.scrollHeight;
    if (naturalH > availH && availH > 300) {
      const scale = Math.max(0.60, availH / naturalH);
      stage.style.transform = `scale(${scale.toFixed(4)})`;
    }
  }

  // ===== Init =====
  loadState();
  initFxCanvas();
  initDealerRig();
  if (window.Shuffle3DEngine && el.shuffle3dCanvas) {
    shuffle3d = new window.Shuffle3DEngine(el.shuffle3dCanvas);
  }
  bindEvents();
  window.addEventListener('resize', fitStageToViewport);
  window.addEventListener('orientationchange', () => setTimeout(fitStageToViewport, 150));
  document.addEventListener('fullscreenchange', () => setTimeout(fitStageToViewport, 80));
  document.addEventListener('webkitfullscreenchange', () => setTimeout(fitStageToViewport, 80));

  el.balanceAmount.textContent = formatBalance(state.balance);
  renderShoe();
  renderBetUI();
  renderRoadmaps();
  renderSettingsUI();
  fitStageToViewport();
  setTimeout(fitStageToViewport, 200);

  // Warm initial greeting from dealer
  speakDealer('greeting', false);
})();
