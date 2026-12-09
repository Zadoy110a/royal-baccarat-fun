/**
 * Official Punto Banco (Baccarat) Game Engine + Derived Roadmaps
 * Strictly for entertainment (virtual play chips only).
 */
(function (global) {
  const SUITS = [
    { key: 'spades', symbol: '♠', color: 'black' },
    { key: 'hearts', symbol: '♥', color: 'red' },
    { key: 'diamonds', symbol: '♦', color: 'red' },
    { key: 'clubs', symbol: '♣', color: 'black' },
  ];

  const RANKS = [
    { label: 'A', value: 1 },
    { label: '2', value: 2 },
    { label: '3', value: 3 },
    { label: '4', value: 4 },
    { label: '5', value: 5 },
    { label: '6', value: 6 },
    { label: '7', value: 7 },
    { label: '8', value: 8 },
    { label: '9', value: 9 },
    { label: '10', value: 0 },
    { label: 'J', value: 0 },
    { label: 'Q', value: 0 },
    { label: 'K', value: 0 },
  ];

  const BET_TYPES = ['playerPair', 'player', 'tie', 'banker', 'bankerPair'];

  function cardPoints(card) {
    return card.value;
  }

  function handTotal(cards) {
    const sum = cards.reduce((acc, c) => acc + cardPoints(c), 0);
    return sum % 10;
  }

  function isPair(cards) {
    return cards.length >= 2 && cards[0].rank === cards[1].rank;
  }

  function shouldPlayerDraw(playerInitialTotal) {
    return playerInitialTotal <= 5;
  }

  function shouldBankerDraw(bankerInitialTotal, playerThirdCard) {
    if (!playerThirdCard) {
      return bankerInitialTotal <= 5;
    }
    const p3 = cardPoints(playerThirdCard);
    switch (bankerInitialTotal) {
      case 0:
      case 1:
      case 2:
        return true;
      case 3:
        return p3 !== 8;
      case 4:
        return p3 >= 2 && p3 <= 7;
      case 5:
        return p3 >= 4 && p3 <= 7;
      case 6:
        return p3 === 6 || p3 === 7;
      default:
        return false;
    }
  }

  class Shoe {
    constructor(decks = 8) {
      this.decks = decks;
      this.cards = [];
      this.totalCards = decks * 52;
      this.cutThreshold = 20;
      this.reset();
    }

    reset() {
      const cards = [];
      for (let d = 0; d < this.decks; d++) {
        for (const suit of SUITS) {
          for (const rank of RANKS) {
            cards.push({
              rank: rank.label,
              value: rank.value,
              suit: suit.key,
              symbol: suit.symbol,
              color: suit.color,
              id: `${d}-${rank.label}-${suit.key}`,
            });
          }
        }
      }
      for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
      }
      this.cards = cards;
    }

    remaining() {
      return this.cards.length;
    }

    needsReshuffle() {
      return this.cards.length <= this.cutThreshold;
    }

    draw() {
      if (this.cards.length === 0) {
        this.reset();
      }
      return this.cards.pop();
    }
  }

  function dealRound(shoe) {
    let reshuffled = false;
    if (shoe.needsReshuffle()) {
      shoe.reset();
      reshuffled = true;
    }

    const p1 = shoe.draw();
    const b1 = shoe.draw();
    const p2 = shoe.draw();
    const b2 = shoe.draw();

    const playerCards = [p1, p2];
    const bankerCards = [b1, b2];

    const dealSequence = [
      { target: 'player', card: p1, index: 0 },
      { target: 'banker', card: b1, index: 0 },
      { target: 'player', card: p2, index: 1 },
      { target: 'banker', card: b2, index: 1 },
    ];

    const playerInit = handTotal(playerCards);
    const bankerInit = handTotal(bankerCards);
    const isNatural = playerInit >= 8 || bankerInit >= 8;

    let playerThird = null;
    let bankerThird = null;

    if (!isNatural) {
      if (shouldPlayerDraw(playerInit)) {
        playerThird = shoe.draw();
        playerCards.push(playerThird);
        dealSequence.push({ target: 'player', card: playerThird, index: 2 });
      }
      if (shouldBankerDraw(bankerInit, playerThird)) {
        bankerThird = shoe.draw();
        bankerCards.push(bankerThird);
        dealSequence.push({ target: 'banker', card: bankerThird, index: 2 });
      }
    }

    const playerScore = handTotal(playerCards);
    const bankerScore = handTotal(bankerCards);

    let winner = 'tie';
    if (playerScore > bankerScore) winner = 'player';
    else if (bankerScore > playerScore) winner = 'banker';

    const playerPair = isPair(playerCards);
    const bankerPair = isPair(bankerCards);

    return {
      reshuffled,
      playerCards,
      bankerCards,
      dealSequence,
      playerScore,
      bankerScore,
      isNatural,
      winner,
      playerPair,
      bankerPair,
    };
  }

  /**
   * Calculate payout returns.
   * commissionMode: 'none' (1:1 banker, 0.5:1 on banker 6) | 'classic' (0.95:1 banker)
   */
  function calculatePayouts(bets, outcome, commissionMode = 'none') {
    const breakdown = {
      player: { bet: bets.player || 0, returned: 0, status: 'none' },
      banker: { bet: bets.banker || 0, returned: 0, status: 'none' },
      tie: { bet: bets.tie || 0, returned: 0, status: 'none' },
      playerPair: { bet: bets.playerPair || 0, returned: 0, status: 'none' },
      bankerPair: { bet: bets.bankerPair || 0, returned: 0, status: 'none' },
    };

    if (breakdown.player.bet > 0) {
      if (outcome.winner === 'player') {
        breakdown.player.returned = breakdown.player.bet * 2;
        breakdown.player.status = 'win';
      } else if (outcome.winner === 'tie') {
        breakdown.player.returned = breakdown.player.bet;
        breakdown.player.status = 'push';
      } else {
        breakdown.player.status = 'lose';
      }
    }

    if (breakdown.banker.bet > 0) {
      if (outcome.winner === 'banker') {
        if (commissionMode === 'classic') {
          breakdown.banker.returned = Math.round(breakdown.banker.bet * 1.95 * 100) / 100;
        } else {
          // No-commission mode: 1:1 (Banker wins with 6 pays 0.5:1)
          const mult = outcome.bankerScore === 6 ? 1.5 : 2;
          breakdown.banker.returned = Math.round(breakdown.banker.bet * mult * 100) / 100;
        }
        breakdown.banker.status = 'win';
      } else if (outcome.winner === 'tie') {
        breakdown.banker.returned = breakdown.banker.bet;
        breakdown.banker.status = 'push';
      } else {
        breakdown.banker.status = 'lose';
      }
    }

    if (breakdown.tie.bet > 0) {
      if (outcome.winner === 'tie') {
        breakdown.tie.returned = breakdown.tie.bet * 9;
        breakdown.tie.status = 'win';
      } else {
        breakdown.tie.status = 'lose';
      }
    }

    if (breakdown.playerPair.bet > 0) {
      if (outcome.playerPair) {
        breakdown.playerPair.returned = breakdown.playerPair.bet * 12;
        breakdown.playerPair.status = 'win';
      } else {
        breakdown.playerPair.status = 'lose';
      }
    }

    if (breakdown.bankerPair.bet > 0) {
      if (outcome.bankerPair) {
        breakdown.bankerPair.returned = breakdown.bankerPair.bet * 12;
        breakdown.bankerPair.status = 'win';
      } else {
        breakdown.bankerPair.status = 'lose';
      }
    }

    const totalBet = BET_TYPES.reduce((s, k) => s + breakdown[k].bet, 0);
    const totalReturned = Math.round(BET_TYPES.reduce((s, k) => s + breakdown[k].returned, 0) * 100) / 100;
    const netProfit = Math.round((totalReturned - totalBet) * 100) / 100;

    return {
      breakdown,
      totalBet,
      totalReturned,
      netProfit,
    };
  }

  /**
   * Build Big Road matrix (6 rows x dynamic columns) + logical column heights for derived roads.
   */
  function buildBigRoad(history, rows = 6) {
    const grid = new Map();
    const logicalColumns = []; // [{ winner, count }]
    let lastNonTie = null;
    let streakStartCol = -1;
    let curCol = 0;
    let curRow = 0;
    let maxCol = 0;

    const getCell = (c, r) => grid.get(`${c},${r}`);
    const setCell = (c, r, val) => {
      grid.set(`${c},${r}`, val);
      if (c > maxCol) maxCol = c;
    };

    for (const item of history) {
      if (item.winner === 'tie') {
        if (lastNonTie) {
          const cell = getCell(curCol, curRow);
          if (cell) cell.ties = (cell.ties || 0) + 1;
        } else {
          const existing = getCell(0, 0);
          if (existing) {
            existing.ties = (existing.ties || 0) + 1;
          } else {
            setCell(0, 0, {
              winner: 'tie',
              ties: 1,
              playerPair: item.playerPair,
              bankerPair: item.bankerPair,
            });
          }
        }
        continue;
      }

      if (!lastNonTie) {
        const existing = getCell(0, 0);
        const leadingTies = existing && existing.winner === 'tie' ? existing.ties : 0;
        streakStartCol = 0;
        curCol = 0;
        curRow = 0;
        setCell(0, 0, {
          winner: item.winner,
          ties: leadingTies,
          playerPair: item.playerPair,
          bankerPair: item.bankerPair,
        });
        logicalColumns.push({ winner: item.winner, count: 1 });
        lastNonTie = item.winner;
      } else if (item.winner === lastNonTie) {
        if (curRow + 1 < rows && !getCell(curCol, curRow + 1)) {
          curRow += 1;
        } else {
          curCol += 1;
        }
        setCell(curCol, curRow, {
          winner: item.winner,
          ties: 0,
          playerPair: item.playerPair,
          bankerPair: item.bankerPair,
        });
        logicalColumns[logicalColumns.length - 1].count += 1;
      } else {
        streakStartCol += 1;
        while (getCell(streakStartCol, 0)) {
          streakStartCol += 1;
        }
        curCol = streakStartCol;
        curRow = 0;
        setCell(curCol, curRow, {
          winner: item.winner,
          ties: 0,
          playerPair: item.playerPair,
          bankerPair: item.bankerPair,
        });
        logicalColumns.push({ winner: item.winner, count: 1 });
        lastNonTie = item.winner;
      }
    }

    return { grid, maxCol, rows, logicalColumns };
  }

  /**
   * Build Derived Road (offset 1 = Big Eye Boy, 2 = Small Road, 3 = Cockroach Pig)
   * Returns color sequence ('red' | 'blue') laid onto a 6-row grid.
   */
  function buildDerivedRoad(logicalColumns, offset = 1, rows = 6) {
    const seq = [];
    for (let c = 0; c < logicalColumns.length; c++) {
      const len = logicalColumns[c].count;
      for (let r = 0; r < len; r++) {
        // Start condition: (c === offset && r >= 1) || c > offset
        if (c < offset || (c === offset && r === 0)) continue;

        let isRed;
        if (r === 0) {
          // Top of a new column: compare depths of (c - 1) and (c - 1 - offset)
          const prevA = logicalColumns[c - 1].count;
          const prevB = logicalColumns[c - 1 - offset].count;
          isRed = prevA === prevB;
        } else {
          // Continuing down a column: check if column (c - offset) has an entry at row r,
          // OR if it had already ended before row (r - 1) (both empty -> red)
          const refLen = logicalColumns[c - offset].count;
          const hasAtR = refLen >= r + 1;
          const hasAtPrev = refLen >= r;
          isRed = hasAtR || !hasAtPrev;
        }
        seq.push(isRed ? 'red' : 'blue');
      }
    }

    // Place derived sequence onto standard Baccarat 6-row grid
    const grid = new Map();
    let lastColor = null;
    let startCol = -1;
    let curCol = 0;
    let curRow = 0;
    let maxCol = 0;

    const getCell = (c, r) => grid.get(`${c},${r}`);
    const setCell = (c, r, color) => {
      grid.set(`${c},${r}`, color);
      if (c > maxCol) maxCol = c;
    };

    for (const color of seq) {
      if (!lastColor) {
        startCol = 0;
        curCol = 0;
        curRow = 0;
        setCell(0, 0, color);
        lastColor = color;
      } else if (color === lastColor) {
        if (curRow + 1 < rows && !getCell(curCol, curRow + 1)) {
          curRow += 1;
        } else {
          curCol += 1;
        }
        setCell(curCol, curRow, color);
      } else {
        startCol += 1;
        while (getCell(startCol, 0)) startCol += 1;
        curCol = startCol;
        curRow = 0;
        setCell(curCol, curRow, color);
        lastColor = color;
      }
    }

    return { grid, maxCol, rows };
  }

  global.BaccaratEngine = {
    Shoe,
    BET_TYPES,
    handTotal,
    isPair,
    shouldPlayerDraw,
    shouldBankerDraw,
    dealRound,
    calculatePayouts,
    buildBigRoad,
    buildDerivedRoad,
  };
})(window);
