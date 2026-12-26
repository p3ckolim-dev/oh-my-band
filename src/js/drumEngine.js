// Oh My Band - Scrolling 5-Lane Drum Rhythm Game Engine
// Manages notes scrolling, dual practice modes (Wait / Tempo), collisions, and canvas drawing.

const LANE_COLORS = {
  crash: "#8a2be2", // Purple
  hihat: "#ff7b00", // Orange
  tom: "#39ff14",   // Neon Green
  snare: "#ff3366", // Neon Red
  kick: "#00f0ff"   // Neon Cyan
};

const LANES_ORDER = ["crash", "hihat", "tom", "snare", "kick"];

export class DrumEngine {
  constructor(canvasId, drumAudio, callbacks) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext("2d");
    this.drumAudio = drumAudio;
    
    // Callbacks
    this.onTargetChanged = callbacks.onTargetChanged || (() => {});
    this.onStatsChanged = callbacks.onStatsChanged || (() => {});
    this.onSongFinished = callbacks.onSongFinished || (() => {});
    this.onMetronomeTick = callbacks.onMetronomeTick || (() => {});

    // State variables
    this.song = null;
    this.practiceMode = "wait"; // "wait" or "tempo"
    this.bpm = 90;
    this.isMetronomeSoundOn = true;
    this.isPlaying = false;
    this.startPending = false;
    this.startRequest = null;
    
    // Game loop timing
    this.currentBeat = 0;
    this.lastTime = 0;
    this.pixelsPerBeat = 180; // horizontal speed
    this.judgmentLineX = 120; // X position where notes must be hit
    
    // Game stats
    this.score = 0;
    this.notesList = []; // flat list of note events
    this.playedNotesCount = 0;
    this.totalNotesCount = 0;
    this.accuracySum = 0;
    this.targetDirty = true;
    this.targetKey = undefined;
    
    // Last metronome beat tracked
    this.lastMetronomeBeat = -1;
    
    // Ratings DOM cache
    this.ratingTextEl = document.getElementById("drum-rating-text");
    this.ratingTimeout = null;
    this.frameId = null;

    // Handle high DPI displays
    this.resizeCanvas();
    window.addEventListener("resize", () => this.resizeCanvas());
  }

  resizeCanvas() {
    if (!this.canvas) return;
    // Assigning canvas dimensions clears its pixels, even when the size is unchanged.
    this.lastDraw = null;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const height = parseFloat(getComputedStyle(this.canvas).getPropertyValue("--drum-track-height")) || 240;
    this.canvas.width = rect.width * dpr;
    this.canvas.height = height * dpr;
    this.ctx.scale(dpr, dpr);
    this.canvas.style.width = `${rect.width}px`;
    this.canvas.style.height = `${height}px`;
    this.draw();
  }

  loadSong(song, practiceMode, bpm, isMetronomeSoundOn) {
    this.stop();
    clearTimeout(this.ratingTimeout);
    this.ratingTextEl.textContent = "";
    this.ratingTextEl.className = "drum-rating-text";
    this.resizeCanvas(); // Synchronize canvas size before drawing/playing
    this.song = song;
    this.practiceMode = practiceMode;
    this.bpm = bpm || song.tempo;
    this.isMetronomeSoundOn = isMetronomeSoundOn;
    
    this.currentBeat = -3.0; // Start at beat -3.0 for a beautiful 4-beat visual lead-in!
    this.lastMetronomeBeat = -4;
    this.playedNotesCount = 0;
    this.accuracySum = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.mistakeMeasures = new Set();
    this.isPlaying = false;

    // Build notes list from song
    this.notesList = song.notes.map((n, index) => ({
      id: index,
      beat: n.beat,
      type: n.type,
      played: false,
      rating: null, // "perfect", "great", "good", "miss"
      color: LANE_COLORS[n.type]
    }));
    
    this.totalNotesCount = this.notesList.length;
    this.targetDirty = true;
    this.targetKey = undefined;
    this.updateTarget();
    this.updateStatsHUD();
    this.draw();
  }

  start() {
    if (this.isPlaying || this.startPending) return;
    const request = this.startRequest = {};
    this.startPending = true;
    const failed = () => {
      if (this.startRequest !== request) return;
      this.startRequest = null;
      this.startPending = false;
      this.setPlayButton("시작 실패 · 다시 시도");
    };
    const ready = () => {
      if (this.startRequest !== request) return;
      this.startRequest = null;
      this.startPending = false;
      this.beginPlayback();
    };
    try {
      const resuming = this.drumAudio.resume();
      if (resuming && typeof resuming.then === 'function') {
        this.setPlayButton("준비 중 · 취소");
        return resuming.then(ready).catch(failed);
      }
      ready(); // Already running: no Promise/frame delay in the input task.
    } catch {
      failed();
    }
  }

  setPlayButton(text, playing = false) {
    const button = document.getElementById("btn-play-pause-tempo");
    if (button) {
      button.textContent = text;
      button.className = `btn btn-primary btn-play${playing ? ' active' : ''}`;
    }
  }

  beginPlayback() {
    this.isPlaying = true;
    this.lastTime = this.clockNow();
    this.lastScheduledBeat = Math.ceil(this.currentBeat) - 1;
    this.setPlayButton("⏸ 일시정지", true);
    this.clockLoop();
    this.gameLoop();
  }

  pause() {
    if (!this.isPlaying && !this.startPending) return;
    this.stop();
    this.setPlayButton("▶ 연주 시작");
  }

  gameLoop() {
    if (!this.isPlaying) return;
    this.draw();
    
    if (this.isPlaying) this.frameId = requestAnimationFrame(() => this.gameLoop());
  }

  clockNow() {
    return this.drumAudio.ctx ? this.drumAudio.ctx.currentTime : performance.now() / 1000;
  }

  syncClock() {
    if (!this.isPlaying) return;
    const now = this.clockNow();
    const dt = Math.max(0, now - this.lastTime);
    this.lastTime = now;
    this.update(dt);
  }

  clockLoop() {
    if (!this.isPlaying) return;
    this.syncClock();
    this.scheduleMetronome();
    if (this.isPlaying) this.logicTimer = setTimeout(() => this.clockLoop(), 25);
  }

  scheduleMetronome() {
    if (!this.isPlaying || !this.drumAudio.ctx || !this.isMetronomeSoundOn) return;
    const rate = this.bpm / 60;
    const next = this.notesList.find(note => !note.played);
    const ceiling = this.practiceMode === 'wait' && next ? next.beat : this.song.maxBeat;
    const horizon = Math.min(ceiling, this.currentBeat + rate * .1);
    // Skip overdue beats after a throttled timer; never emit a catch-up burst.
    let beat = Math.max(this.lastScheduledBeat + 1, Math.ceil(this.currentBeat - .02));
    while (beat <= horizon && beat < this.song.maxBeat) {
      const when = this.drumAudio.ctx.currentTime + Math.max(0, (beat - this.currentBeat) / rate);
      this.drumAudio.playMetronomeTick(when, beat % 4 === 0);
      this.lastScheduledBeat = beat++;
    }
  }

  setBPM(bpm) {
    this.syncClock();
    this.bpm = bpm;
    this.drumAudio.cancelMetronome?.();
    this.lastScheduledBeat = Math.floor(this.currentBeat);
  }

  update(dt) {
    if (this.practiceMode === "wait") {
      // WAIT MODE
      // Find the first unplayed note
      const firstUnplayed = this.notesList.find(n => !n.played);
      
      if (firstUnplayed) {
        // Broadcast the currently expected drum hit
        this.updateTarget();

        // Scroll forward toward the note's beat
        if (this.currentBeat < firstUnplayed.beat) {
          const beatsPerSecond = this.bpm / 60;
          this.currentBeat += dt * beatsPerSecond;
          
          // Keep it capped exactly at the note's beat so it pauses
          if (this.currentBeat >= firstUnplayed.beat) {
            this.currentBeat = firstUnplayed.beat;
          }
        }
      } else {
        // No unplayed notes left, finish the song!
        this.currentBeat += dt * (this.bpm / 60);
        if (this.currentBeat >= this.song.maxBeat) {
          this.finish();
        }
      }
    } else {
      // TEMPO MODE: continuous scrolling based on BPM
      const beatsPerSecond = this.bpm / 60;
      this.currentBeat += dt * beatsPerSecond;
      
      // Auto-miss notes that passed the judgment line too far
      this.notesList.forEach(n => {
        if (!n.played && n.beat < this.currentBeat - 0.35) {
          n.played = true;
          this.targetDirty = true;
          n.rating = "miss";
          this.triggerRating("miss");
          this.playedNotesCount++;
          this.combo = 0;
          this.mistakeMeasures.add(Math.floor((n.beat - 1) / 4) + 1);
          this.updateStatsHUD();
        }
      });

      // Update next expected notes
      this.updateTarget();

      // Check if song has completed
      if (this.currentBeat >= this.song.maxBeat) {
        this.finish();
      }
    }

    // Metronome tick logic
    const currentIntBeat = Math.floor(this.currentBeat);
    if (currentIntBeat > this.lastMetronomeBeat) {
      this.lastMetronomeBeat = currentIntBeat;
      this.onMetronomeTick(currentIntBeat);
    }
  }

  // Handle a user hit event (keyboard, mouse or MIDI)
  hit(type) {
    this.syncClock();
    if (!this.isPlaying || !this.song) {
      // Play sound even if not playing for sandbox feeling
      this.drumAudio.play(type);
      return;
    }

    // Always play sound
    this.drumAudio.play(type);

    if (this.practiceMode === "wait") {
      // WAIT MODE collision
      // Find all unplayed notes at the current beat (with small tolerance)
      const currentBeatNotes = this.notesList.filter(n => !n.played && Math.abs(n.beat - this.currentBeat) < 0.01);
      if (currentBeatNotes.length > 0) {
        // Match the hit type with any of the unplayed notes at the current beat
        const matchingNote = currentBeatNotes.find(n => n.type === type);
        if (matchingNote) {
          // HIT!
          matchingNote.played = true;
          this.targetDirty = true;
          matchingNote.rating = "perfect";
          this.triggerRating("perfect");
          this.playedNotesCount++;
          this.accuracySum += 100;
          this.recordHit(100);
          this.updateStatsHUD();
          this.updateTarget();
          return;
        }
      }
    } else {
      // TEMPO MODE collision
      // Find the closest unplayed note in this specific lane
      const laneNotes = this.notesList.filter(n => n.type === type && !n.played);
      if (laneNotes.length > 0) {
        // Sort by proximity to current beat
        laneNotes.sort((a, b) => Math.abs(a.beat - this.currentBeat) - Math.abs(b.beat - this.currentBeat));
        const closestNote = laneNotes[0];
        const diff = Math.abs(closestNote.beat - this.currentBeat);
        
        if (diff <= 0.35) {
          closestNote.played = true;
          this.targetDirty = true;
          this.playedNotesCount++;
          
          let scorePercent = 0;
          if (diff <= 0.1) {
            closestNote.rating = "perfect";
            scorePercent = 100;
          } else if (diff <= 0.22) {
            closestNote.rating = "great";
            scorePercent = 85;
          } else {
            closestNote.rating = "good";
            scorePercent = 60;
          }
          
          this.accuracySum += scorePercent;
          this.recordHit(scorePercent);
          this.triggerRating(closestNote.rating);
          this.updateStatsHUD();
          this.updateTarget();
          return;
        }
      }
    }
    // An unmatched strike never consumes a different instrument's note.
    this.combo = 0;
    const next = this.notesList.find(n => !n.played);
    if (next) this.mistakeMeasures.add(Math.floor((next.beat - 1) / 4) + 1);
    this.triggerRating("wrong");
    this.updateStatsHUD();
  }

  recordHit(points) {
    this.score += points;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
  }

  updateTarget() {
    if (!this.targetDirty) return;
    this.targetDirty = false;
    const next = this.notesList.find(n => !n.played);
    const types = next ? this.notesList.filter(n => !n.played && n.beat === next.beat).map(n => n.type) : [];
    const key = next ? `${next.id}:${types.join(',')}` : null;
    if (key === this.targetKey) return;
    this.targetKey = key;
    this.onTargetChanged(next ? { name: types.map(t => t.toUpperCase()).join(" + "), types } : null);
  }

  triggerRating(rating) {
    if (!this.ratingTextEl) return;
    
    // Cancel previous transitions
    this.ratingTextEl.className = "drum-rating-text";
    void this.ratingTextEl.offsetWidth; // Reflow to reset animation
    
    this.ratingTextEl.textContent = rating === "wrong" ? "박자와 패드를 확인하세요" : rating.toUpperCase();
    this.ratingTextEl.classList.add(`rating-${rating}`, "show");
    
    if (this.ratingTimeout) clearTimeout(this.ratingTimeout);
    this.ratingTimeout = setTimeout(() => {
      this.ratingTextEl.classList.remove("show");
    }, 550);
  }

  getOverallAccuracy() {
    if (this.playedNotesCount === 0) return 0;
    // Calculate accuracy including auto-misses
    const played = this.notesList.filter(n => n.played);
    if (played.length === 0) return 100;
    
    const sum = played.reduce((acc, note) => {
      if (note.rating === "perfect") return acc + 100;
      if (note.rating === "great") return acc + 85;
      if (note.rating === "good") return acc + 60;
      return acc; // miss is 0
    }, 0);

    return Math.round(sum / this.totalNotesCount);
  }

  updateStatsHUD() {
    // Live feedback uses judged targets; the final result keeps the whole-song denominator.
    const accuracy = this.playedNotesCount > 0 ? Math.round(this.accuracySum / this.playedNotesCount) : null;
    const progressString = `${this.playedNotesCount}/${this.totalNotesCount}`;
    const progressPercent = this.totalNotesCount > 0 ? (this.playedNotesCount / this.totalNotesCount) * 100 : 0;
    
    this.onStatsChanged(accuracy, progressString, progressPercent);
  }

  draw() {
    if (!this.canvas) return;

    const dpr = window.devicePixelRatio || 1;
    const previous = this.lastDraw;
    if (this.practiceMode === 'wait' && previous &&
        previous.notes === this.notesList && previous.played === this.playedNotesCount &&
        previous.beat === this.currentBeat && previous.width === this.canvas.width &&
        previous.height === this.canvas.height && previous.dpr === dpr &&
        previous.spacing === this.pixelsPerBeat && previous.line === this.judgmentLineX) return;
    this.lastDraw = this.practiceMode === 'wait' ? {
      notes: this.notesList, played: this.playedNotesCount, beat: this.currentBeat,
      width: this.canvas.width, height: this.canvas.height, dpr,
      spacing: this.pixelsPerBeat, line: this.judgmentLineX
    } : null;
    
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;
    
    // Clear canvas
    this.ctx.clearRect(0, 0, w, h);
    
    // Draw lane lines background
    const laneHeight = h / LANES_ORDER.length;
    
    // Draw vertical timeline bars (grid lines for beats)
    const beatsInView = w / this.pixelsPerBeat;
    const startBeat = Math.max(1, Math.floor(this.currentBeat - 1));
    const endBeat = Math.ceil(this.currentBeat + beatsInView);
    
    this.ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
    this.ctx.lineWidth = 1;
    for (let b = startBeat; b <= endBeat; b++) {
      const x = this.judgmentLineX + (b - this.currentBeat) * this.pixelsPerBeat;
      if (x > this.judgmentLineX && x < w) {
        this.ctx.beginPath();
        this.ctx.moveTo(x, 0);
        this.ctx.lineTo(x, h);
        this.ctx.stroke();
        
      }
    }

    // Draw horizontal lane dividing tracks
    for (let i = 0; i <= LANES_ORDER.length; i++) {
      this.ctx.strokeStyle = i === 0 || i === LANES_ORDER.length ? "rgba(255,255,255,0.12)" : "rgba(255, 255, 255, 0.06)";
      this.ctx.lineWidth = i === 0 || i === LANES_ORDER.length ? 2 : 1;
      this.ctx.beginPath();
      this.ctx.moveTo(0, i * laneHeight);
      this.ctx.lineTo(w, i * laneHeight);
      this.ctx.stroke();
    }

    // Draw scrolling notes
    this.notesList.forEach(note => {
      if (note.played) return; // Only unplayed targets remain on the track in either mode.
      
      const laneIndex = LANES_ORDER.indexOf(note.type);
      const x = this.judgmentLineX + (note.beat - this.currentBeat) * this.pixelsPerBeat;
      const y = laneIndex * laneHeight + laneHeight / 2;
      
      // Only draw visible notes
      if (x > -30 && x < w + 30) {
        this.ctx.shadowBlur = 12;
        this.ctx.shadowColor = note.color;
        
        // Draw note pill shape
        this.ctx.fillStyle = note.color;
        this.ctx.beginPath();
        this.ctx.arc(x, y, 11, 0, Math.PI * 2);
        this.ctx.fill();
        
        // Inner core white glow for realistic arcade look
        this.ctx.shadowBlur = 0;
        this.ctx.fillStyle = "#ffffff";
        this.ctx.beginPath();
        this.ctx.arc(x, y, 4, 0, Math.PI * 2);
        this.ctx.fill();
      }
    });

    // Keep fixed labels readable above moving notes, with an opaque halo on the dark track.
    this.ctx.shadowBlur = 0;
    this.ctx.fillStyle = "#f3f4f6";
    this.ctx.strokeStyle = "#0f1016";
    this.ctx.lineJoin = "round";
    this.ctx.lineWidth = 4;
    this.ctx.font = "bold 11px sans-serif";
    LANES_ORDER.forEach((lane, index) => {
      const label = lane === "hihat" ? "HI-HAT" : lane.toUpperCase();
      const y = index * laneHeight + laneHeight / 2 + 4;
      this.ctx.strokeText(label, 12, y);
      this.ctx.fillText(label, 12, y);
    });
    this.ctx.font = "11px monospace";
    for (let b = startBeat; b <= endBeat; b++) {
      const x = this.judgmentLineX + (b - this.currentBeat) * this.pixelsPerBeat;
      const label = `${b}`;
      // Leave the judgment marker clear and omit partially clipped numbers without layout reads.
      if (x > this.judgmentLineX + 24 && x + 4 + label.length * 7 <= w - 4) {
        this.ctx.strokeText(label, x + 4, 12);
        this.ctx.fillText(label, x + 4, 12);
      }
    }

    // Draw vertical judgment line (판정선) on top
    this.ctx.shadowBlur = 15;
    this.ctx.shadowColor = "rgba(0, 240, 255, 0.6)";
    this.ctx.strokeStyle = "#00f0ff";
    this.ctx.lineWidth = 3;
    this.ctx.beginPath();
    this.ctx.moveTo(this.judgmentLineX, 0);
    this.ctx.lineTo(this.judgmentLineX, h);
    this.ctx.stroke();
    
    // Draw target ring indicator at judgment intersections for upcoming notes
    this.ctx.shadowBlur = 0;
    this.ctx.strokeStyle = "rgba(0, 240, 255, 0.25)";
    this.ctx.lineWidth = 1;
    for (let i = 0; i < LANES_ORDER.length; i++) {
      this.ctx.beginPath();
      this.ctx.arc(this.judgmentLineX, i * laneHeight + laneHeight / 2, 13, 0, Math.PI * 2);
      this.ctx.stroke();
    }
  }

  finish() {
    this.stop();
    this.targetDirty = false;
    if (this.targetKey !== null) {
      this.targetKey = null;
      this.onTargetChanged(null);
    }
    
    const accuracy = this.getOverallAccuracy();
    let rank = "D";
    if (accuracy >= 95) rank = "S";
    else if (accuracy >= 85) rank = "A";
    else if (accuracy >= 70) rank = "B";
    else if (accuracy >= 50) rank = "C";

    this.onSongFinished({
      isDemo: false,
      accuracy: accuracy,
      rank: rank,
      progressString: `${this.playedNotesCount} / ${this.totalNotesCount}`,
      playedCount: this.playedNotesCount,
      totalNotes: this.totalNotesCount,
      hitCount: this.notesList.filter(n => n.played && n.rating !== "miss").length,
      score: this.score,
      maxCombo: this.maxCombo,
      mistakeMeasures: [...this.mistakeMeasures].sort((a, b) => a - b)
    });
  }

  stop() {
    if (this.startPending) this.setPlayButton("▶ 연주 시작");
    this.startRequest = null;
    this.startPending = false;
    this.isPlaying = false;
    clearTimeout(this.logicTimer);
    this.logicTimer = null;
    this.drumAudio.cancelMetronome?.();
    cancelAnimationFrame(this.frameId);
    this.frameId = null;
  }
}
