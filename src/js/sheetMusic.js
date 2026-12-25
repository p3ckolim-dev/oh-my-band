import renderAbc from 'abcjs/src/api/abc_tunebook_svg.js';
import { PianoRoll } from './pianoRoll.js';

export class SheetMusicController {
  constructor(containerId, options = {}) {
    this.containerId = containerId;
    this.abcString = "";
    this.visualObj = null;
    this.notes = []; // Parsed note elements in order
    this.currentIndex = 0;
    
    // Performance stats
    this.notesPlayed = 0;
    this.correctNotesPlayed = 0;
    this.accuracy = 100;
    
    // Callbacks
    this.onTargetChanged = options.onTargetChanged || null; // fn(noteData)
    this.onStatsChanged = options.onStatsChanged || null;   // fn(accuracy, progressString, progressPercent)
    this.onSongFinished = options.onSongFinished || null;   // fn(finalStats)
    this.onMetronomeTick = options.onMetronomeTick || null; // fn(tickCount)
    this.onDemoPlayNote = options.onDemoPlayNote || null;   // fn(midi, durationMs)
    
    // Metronome Timing Engine
    this.isMetronomePlaying = false; // Unified metronome flag
    this.isTempoPlaying = false;     // Specific to Tempo Auto-Advance
    this.isDemoPlaying = false;      // Auto Play Demo flag
    this.tempoBPM = 80;
    this.tempoTimer = null;
    this.waitTickAt = null;
    this.metronomeFrame = null;
    this.metronomeDisplayTick = null;
    this.metronomeGeneration = 0;
    this.tempoWindowStart = null;
    this.tempoWindowEnd = null;
    this.tempoTimerVersion = 0;
    this.tempoFrame = null;
    this.tempoMarks = new Map();
    this.tempoWindowStatus = null;
    this.tempoDisplayTick = null;
    this.tempoResultSent = false;
    this.tempoDisplayedIndex = null;
    this.tempoDisplayedDeadline = null;
    this.tempoCursorDestination = null;
    this.tempoSvgNotes = null;
    this.tempoCueIndex = null;
    this.mode = "wait"; // 'wait' or 'tempo'
    
    // Metronome Sound details
    this.isMetronomeSoundOn = true;
    this.metronomeAudioCtx = null;
    this.metronomeTickCount = 0;
    
    // Track note window in Tempo Mode
    this.noteWindowPlayed = false;
    
    // Playback Cursor
    this.cursorEl = null;
    
    this.resetInputHistory();
  }

  resetInputHistory() {
    this.directInputTimes = new Map();
    this.lastCorrectNoteTime = -Infinity;
    this.lastMicInputTime = -Infinity;
    this.lastMicNote = null;
    this.noteWindowPlayed = false;
  }

  setMode(mode) {
    this.mode = mode;
    this.stopMetronome();
    this.resetInputHistory();
  }

  setBPM(bpm) {
    const nextBPM = Number(bpm);
    if (!Number.isFinite(nextBPM) || nextBPM <= 0) return;
    if (this.mode === 'tempo' && this.isTempoPlaying && this.tempoWindowEnd !== null) {
      const now = performance.now();
      this.syncTempoClock(now);
      if (this.isTempoPlaying) {
        const fraction = Math.min(1, Math.max(0, (now - this.tempoWindowStart) / (this.tempoWindowEnd - this.tempoWindowStart)));
        this.tempoBPM = nextBPM;
        const duration = this.tempoDuration();
        this.tempoWindowStart = now - fraction * duration;
        this.tempoWindowEnd = this.tempoWindowStart + duration;
        this.reserveTempoWindow();
        this.publishTempoCue();
        this.queueTempoDisplay();
      } else this.tempoBPM = nextBPM;
      return;
    }
    this.tempoBPM = nextBPM;
    if (this.isMetronomePlaying) {
      this.restartMetronomeTimer();
    }
  }

  setMetronomeSound(enabled) {
    this.isMetronomeSoundOn = Boolean(enabled);
  }

  render(abcString) {
    this.stopMetronome();
    this.stopDemoPlay();
    this.abcString = abcString;
    this.currentIndex = 0;
    this.notesPlayed = 0;
    this.correctNotesPlayed = 0;
    this.accuracy = 100;
    this.resetInputHistory();

    this.cursorEl = document.getElementById("playback-cursor");
    if (this.cursorEl) {
      this.cursorEl.classList.remove("active");
    }

    const container = document.getElementById(this.containerId);
    let staffWidth = 800; // Fallback width
    if (container) {
      // Set the staff width to match the interior client space of the container (minus standard margins)
      staffWidth = Math.max(container.clientWidth - 24, 240);
    }

    // The app already shows the title and credit; avoid reserving invisible SVG headings.
    const scoreABC = this.abcString.split('\n').filter(line => !/^[TC]:/.test(line)).join('\n');
    this.visualObj = renderAbc(this.containerId, scoreABC, {
      responsive: "resize", // Stretch and scale beautifully matching the parent card's width
      add_classes: true,
      scale: 1,
      paddingtop: 8,
      paddingbottom: 8,
      paddingright: 12,
      paddingleft: 12,
      staffwidth: staffWidth,
      stretchlast: 1, // Stretch last line to match the full width of preceding staff lines
      wrap: {
        minSpacing: 1.5,  // Minimum spacing factor per note
        maxSpacing: 3.0,  // Maximum spacing factor per note
        preferredMeasuresPerLine: 4 // Even 4-measure distribution per line
      }
    });

    // Parse the actual notes inside the generated tune object
    this.parseNotes();
    this.updateStats();
    
    if (this.notes.length > 0) {
      this.highlightTargetNote();
    } else {
      console.warn("No notes parsed from ABC notation!");
    }
  }

  // Traverse abcjs tune AST to build sequential note index
  parseNotes() {
    this.notes = [];
    if (!this.visualObj || this.visualObj.length === 0) {
      return;
    }
    
    const tune = this.visualObj[0];
    const lines = tune.lines || [];
    
    const offsetMap = [0, 2, 4, 5, 7, 9, 11]; // C, D, E, F, G, A, B
    
    for (const line of lines) {
      const staffs = line.staff || line.staffs || [];
      const staffsArray = Array.isArray(staffs) ? staffs : [staffs];
      
      for (const staff of staffsArray) {
        // Parse key signature accidentals for this staff
        let keyAccidentals = {};
        if (staff.key && staff.key.accidentals) {
          for (const accObj of staff.key.accidentals) {
            const dName = accObj.note.toUpperCase();
            let offset = 0;
            if (accObj.acc === "sharp") offset = 1;
            else if (accObj.acc === "flat") offset = -1;
            else if (accObj.acc === "dblsharp") offset = 2;
            else if (accObj.acc === "dblflat") offset = -2;
            keyAccidentals[dName] = offset;
          }
        }
        
        const voices = staff.voices || [];
        for (const voice of voices) {
          if (!Array.isArray(voice)) {
            continue;
          }
          
          for (const el of voice) {
            if (el.el_type === "note") {
              if (el.pitches && el.pitches.length > 0) {
                const pitchObj = el.pitches[0];
                
                if (pitchObj.pitch !== undefined) {
                  const p = pitchObj.pitch;
                  const name = pitchObj.name || "C";
                  const accidental = pitchObj.accidental;
                  
                  // Calculate base MIDI relative to Middle C (C4 = 60)
                  let k = Math.floor(p / 7);
                  let r = p % 7;
                  if (r < 0) {
                    r += 7;
                  }
                  let baseMidi = 60 + k * 12 + offsetMap[r];

                  let accidentalOffset = 0;
                  let hasAccidental = false;

                  if (accidental) {
                    hasAccidental = true;
                    if (accidental === 'sharp' || accidental === '^') {
                      accidentalOffset = 1;
                    } else if (accidental === 'flat' || accidental === '_') {
                      accidentalOffset = -1;
                    } else if (accidental === 'dblsharp' || accidental === '^^') {
                      accidentalOffset = 2;
                    } else if (accidental === 'dblflat' || accidental === '__') {
                      accidentalOffset = -2;
                    } else if (accidental === 'natural' || accidental === '=') {
                      accidentalOffset = 0;
                    }
                  }

                  if (!hasAccidental) {
                    const diatonicName = name.charAt(0).toUpperCase();
                    if (keyAccidentals && keyAccidentals[diatonicName] !== undefined) {
                      accidentalOffset = keyAccidentals[diatonicName];
                    }
                  }

                  const midiVal = baseMidi + accidentalOffset;
                  
                  this.notes.push({
                    midi: midiVal,
                    name: PianoRoll.getNoteName(midiVal),
                    duration: el.duration || 1, // beat length multiplier
                    element: el
                  });
                } else {
                }
              } else {
              }
            }
          }
        }
      }
    }
  }

  // Core Practice Judgment Hook
  checkPlayedNote(midiNote, source = 'mic') {
    const now = performance.now();
    // Screen input starts a sound even when judgment is wrong or already filled.
    // Keep every pitch so another direct key cannot replace its echo protection.
    if (source === 'direct') this.directInputTimes.set(midiNote, now);
    if (this.isTempoPlaying && this.tempoWindowEnd !== null && this.syncTempoClock(now) && this.isTempoPlaying) {
      this.reserveTempoWindow();
      this.publishTempoCue();
      this.queueTempoDisplay();
    }
    if (source === 'mic' && now - (this.directInputTimes.get(midiNote) ?? -Infinity) < 280) return null;
    if (this.isDemoPlaying) return null; // Ignore external inputs during automated play
    if (this.notes.length === 0 || this.currentIndex >= this.notes.length) return null;

    const target = this.notes[this.currentIndex];
    if (this.mode !== 'wait' && !(this.mode === 'tempo' && this.isTempoPlaying)) return null;
    if (this.mode === 'tempo' && this.noteWindowPlayed) return null;
    if (source === 'mic') {
      // Detector emissions are signals, not discrete presses. Keep the noise gate
      // source-local and reject duplicates before they affect attempts/accuracy.
      if (midiNote === this.lastMicNote && now - this.lastMicInputTime < 280) return null;
      if (midiNote === target.midi && now - this.lastCorrectNoteTime < 280) return null;
      this.lastMicNote = midiNote;
      this.lastMicInputTime = now;
    }
    
    if (this.mode === "wait") {
      this.notesPlayed++;
      
      if (midiNote === target.midi) {
        if (source === 'mic') this.lastCorrectNoteTime = now;
        
        this.correctNotesPlayed++;
        this.markNoteElement("correct");
        
        this.currentIndex++;
        this.updateStats();
        
        if (this.currentIndex >= this.notes.length) {
          this.highlightTargetNote(); // clear
          this.stopMetronome();
          if (this.onSongFinished) {
            this.onSongFinished({
              accuracy: this.accuracy,
              totalNotes: this.notes.length
            });
          }
        } else {
          this.highlightTargetNote();
        }
        
        return { isMatch: true, targetNote: target };
      } else {
        this.markNoteElement("wrong");
        this.updateStats();
        return { isMatch: false, targetNote: target };
      }
    } 
    else if (this.mode === "tempo" && this.isTempoPlaying) {
      if (midiNote === target.midi) {
        if (!this.noteWindowPlayed) {
          if (source === 'mic') this.lastCorrectNoteTime = now;
          this.noteWindowPlayed = true;
          this.correctNotesPlayed++;
          this.setTempoMark('correct');
          this.calculateAccuracy();
          this.queueTempoDisplay();
          return { isMatch: true, targetNote: target };
        }
      } else {
        this.setTempoMark('wrong');
        this.calculateAccuracy();
        this.queueTempoDisplay();
        return { isMatch: false, targetNote: target };
      }
    }
    
    return null;
  }

  scoreNoteElements() {
    const select = () => document.querySelectorAll(`#${this.containerId} .abcjs-note`);
    // The rendered score is stable during a tempo run; render/stop clears this list.
    if (this.isTempoPlaying) return this.tempoSvgNotes ??= select();
    return select();
  }

  // Highlight active note and advance SVG class styling
  highlightTargetNote(durationMs = 0) {
    const svgNotes = this.scoreNoteElements();
    svgNotes.forEach(el => {
      el.classList.remove("abcjs-target");
    });

    if (this.currentIndex < this.notes.length) {
      const target = this.notes[this.currentIndex];
      
      if (svgNotes[this.currentIndex]) {
        const svgNote = svgNotes[this.currentIndex];
        svgNote.classList.add("abcjs-target");
        
        // Auto scroll to active note
        const scoreViewport = svgNote.closest('.sheet-music-card');
        if (scoreViewport) {
          const noteBox = svgNote.getBoundingClientRect();
          const viewBox = scoreViewport.getBoundingClientRect();
          if (noteBox.top < viewBox.top + 30 || noteBox.bottom > viewBox.bottom - 24) {
            scoreViewport.scrollTop += noteBox.top - viewBox.top - 36;
          }
        }

        // Update Playback Cursor position
        if (!this.cursorEl) {
          this.cursorEl = document.getElementById("playback-cursor");
        }
        if (this.cursorEl) {
          const container = document.getElementById(this.containerId);
          const card = container.closest(".sheet-music-card");
          
          if (card) {
            const noteRect = svgNote.getBoundingClientRect();
            const cardRect = card.getBoundingClientRect();
            
            // Calculate current relative coordinates
            const relativeLeft = noteRect.left - cardRect.left + card.scrollLeft;
            const relativeTop = noteRect.top - cardRect.top + card.scrollTop;
            const cursorWidth = this.cursorEl.offsetWidth || 36;
            
            const currX = relativeLeft + noteRect.width / 2 - (cursorWidth / 2);
            const currY = relativeTop - 5;
            const currHeight = noteRect.height + 10;
            
            if (durationMs && durationMs > 0 && (this.mode === "tempo" || this.isDemoPlaying)) {
              // --- LOOK-AHEAD playhead transition for Tempo/Autoplay mode ---
              let destX = currX;
              let destY = currY;
              let destHeight = currHeight;
              
              const nextIndex = this.currentIndex + 1;
              if (nextIndex < this.notes.length && svgNotes[nextIndex]) {
                const nextSvgNote = svgNotes[nextIndex];
                const nextNoteRect = nextSvgNote.getBoundingClientRect();
                
                const nextRelativeLeft = nextNoteRect.left - cardRect.left + card.scrollLeft;
                const nextRelativeTop = nextNoteRect.top - cardRect.top + card.scrollTop;
                
                const nextX = nextRelativeLeft + nextNoteRect.width / 2 - (cursorWidth / 2);
                const nextY = nextRelativeTop - 5;
                const nextHeight = nextNoteRect.height + 10;
                
                // Check if the next note is on the same staff line (system)
                // If on a different line, sweep horizontally to the right on the current line,
                // and snap to the next line at the start of the next note.
                if (Math.abs(nextY - currY) < 30) {
                  destX = nextX;
                  destY = nextY;
                  destHeight = nextHeight;
                } else {
                  // Different staff line: sweep to the right of the current note
                  destX = currX + 60;
                }
              } else {
                // Last note: sweep a bit to the right to complete the beat
                destX = currX + 60;
              }
              
              // Force CSS transition reflow sequence:
              if (this.isTempoPlaying) {
                this.tempoCursorDestination = { left: `${destX}px`, top: `${destY}px`, height: `${destHeight}px` };
              }
              // 1. Temporarily disable transitions
              this.cursorEl.style.transition = 'none';
              // 2. Set position instantly to the START of the current note (currX)
              this.cursorEl.style.left = `${currX}px`;
              this.cursorEl.style.top = `${currY}px`;
              this.cursorEl.style.height = `${currHeight}px`;
              // 3. Force reflow to flush instant position styles
              this.cursorEl.offsetHeight; 
              // 4. Enable linear transition matching note duration
              this.cursorEl.style.transition = `left ${durationMs}ms linear, top 0.3s ease-out, height 0.3s ease-out, opacity 0.25s ease`;
              // 5. Set target position to destination (destX)
              this.cursorEl.style.left = `${destX}px`;
              this.cursorEl.style.top = `${destY}px`;
              this.cursorEl.style.height = `${destHeight}px`;
            } else {
              // --- snappy transition for Wait practice mode ---
              this.cursorEl.style.transition = `left 0.15s ease-out, top 0.25s ease-out, height 0.25s ease-out, opacity 0.2s ease`;
              this.cursorEl.style.left = `${currX}px`;
              this.cursorEl.style.top = `${currY}px`;
              this.cursorEl.style.height = `${currHeight}px`;
            }
            
            this.cursorEl.classList.add("active");
          }
        }
      }
      
      if (this.onTargetChanged) {
        this.onTargetChanged(target);
      }
    } else {
      if (this.cursorEl) {
        this.cursorEl.classList.remove("active");
      }
      if (this.onTargetChanged) {
        this.onTargetChanged(null);
      }
    }
  }

  markNoteElement(status, index = this.currentIndex) {
    const svgNotes = this.scoreNoteElements();
    const el = svgNotes[index];
    
    if (el) {
      if (status === "correct") {
        el.classList.remove("abcjs-played-wrong");
        el.classList.add("abcjs-played-correct");
      } else if (status === "wrong") {
        el.classList.add("abcjs-played-wrong");
        
        setTimeout(() => {
          el.classList.remove("abcjs-played-wrong");
        }, 600);
      }
    }
  }

  updateStats() {
    this.calculateAccuracy();
    if (this.notesPlayed === 0) this.resetInputHistory();
    this.publishStats();
  }

  calculateAccuracy() {
    if (this.notesPlayed > 0) {
      this.accuracy = Math.round((this.correctNotesPlayed / this.notesPlayed) * 100);
    } else {
      this.accuracy = 100;
    }
  }

  publishStats() {
    const progressStr = `${this.currentIndex} / ${this.notes.length}`;
    const progressPercent = this.notes.length > 0 
      ? Math.round((this.currentIndex / this.notes.length) * 100)
      : 0;

    if (this.onStatsChanged) {
      this.onStatsChanged(this.accuracy, progressStr, progressPercent);
    }
  }

  // --- UNIFIED METRONOME & AUDIO CLICK ENGINE ---

  playClickSound(isStrong) {
    if (!this.isMetronomeSoundOn) return;
    try {
      if (!this.metronomeAudioCtx) {
        this.metronomeAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (this.metronomeAudioCtx.state === "suspended") {
        this.metronomeAudioCtx.resume();
      }
      
      const osc = this.metronomeAudioCtx.createOscillator();
      const gainNode = this.metronomeAudioCtx.createGain();
      
      osc.type = "sine";
      // First beat of measure has higher pitch
      osc.frequency.setValueAtTime(isStrong ? 1200 : 800, this.metronomeAudioCtx.currentTime);
      
      gainNode.gain.setValueAtTime(0.12, this.metronomeAudioCtx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, this.metronomeAudioCtx.currentTime + 0.05);
      
      osc.connect(gainNode);
      gainNode.connect(this.metronomeAudioCtx.destination);
      
      osc.start();
      osc.stop(this.metronomeAudioCtx.currentTime + 0.06);
    } catch (e) {
      console.warn("Metronome sound failed to play", e);
    }
  }

  startMetronome() {
    this.stopMetronome();
    this.isMetronomePlaying = true;
    this.metronomeTickCount = 0;
    
    if (this.mode === "wait") {
      this.waitTickAt = performance.now();
      this.waitModeMetronomeStep();
    } else if (this.mode === "tempo") {
      this.currentIndex = 0;
      this.notesPlayed = 0;
      this.correctNotesPlayed = 0;
      this.accuracy = 100;
      this.resetInputHistory();
      this.tempoResultSent = false;
      this.isTempoPlaying = true;
      this.tempoModeMetronomeStep();
    }
  }

  stopMetronome() {
    this.isMetronomePlaying = false;
    this.isTempoPlaying = false;
    this.metronomeGeneration++;
    this.waitTickAt = null;
    this.tempoTimerVersion++;
    this.tempoWindowStart = null;
    this.tempoWindowEnd = null;
    this.tempoWindowStatus = null;
    this.tempoDisplayedIndex = null;
    this.tempoDisplayedDeadline = null;
    this.tempoCursorDestination = null;
    this.tempoSvgNotes = null;
    this.tempoCueIndex = null;
    if (this.tempoFrame !== null) cancelAnimationFrame(this.tempoFrame);
    this.tempoFrame = null;
    this.tempoDisplayTick = null;
    this.tempoMarks.clear();
    if (this.tempoTimer) {
      clearTimeout(this.tempoTimer);
      this.tempoTimer = null;
    }
    if (this.metronomeFrame !== null) cancelAnimationFrame(this.metronomeFrame);
    this.metronomeFrame = null;
    this.metronomeDisplayTick = null;
  }

  restartMetronomeTimer() {
    if (this.tempoTimer) clearTimeout(this.tempoTimer);
    if (this.mode === "wait") {
      this.metronomeGeneration++;
      if (this.metronomeFrame !== null) cancelAnimationFrame(this.metronomeFrame);
      this.metronomeFrame = null;
      this.waitTickAt = performance.now() + 60000 / this.tempoBPM;
      this.reserveWaitTick();
    } else {
      this.tempoModeMetronomeStep();
    }
  }

  reserveWaitTick() {
    const generation = this.metronomeGeneration;
    this.tempoTimer = setTimeout(() => {
      if (generation === this.metronomeGeneration) this.waitModeMetronomeStep();
    }, Math.max(0, this.waitTickAt - performance.now()));
  }

  // Wait Mode Metronome: steady background ticking only, no progression
  waitModeMetronomeStep() {
    if (!this.isMetronomePlaying || this.mode !== "wait") return;
    
    const intervalMs = 60000 / this.tempoBPM;
    const now = performance.now();
    this.waitTickAt ??= now;
    // Skip overdue beats instead of replaying a backlog or shifting every deadline.
    const skipped = Math.max(0, Math.floor((now - this.waitTickAt) / intervalMs));
    this.metronomeTickCount += skipped;
    this.waitTickAt += skipped * intervalMs;
    // A beat at least half an interval late would crowd the next on-time beat.
    if (now - this.waitTickAt >= intervalMs / 2) {
      this.metronomeTickCount++;
      this.waitTickAt += intervalMs;
      this.reserveWaitTick();
      return;
    }
    const tick = this.metronomeTickCount;
    this.playClickSound(tick % 4 === 0);
    this.metronomeTickCount++;
    this.waitTickAt += intervalMs;
    const generation = this.metronomeGeneration;
    this.reserveWaitTick();

    this.metronomeDisplayTick = tick;
    if (this.onMetronomeTick && this.metronomeFrame === null) {
      this.metronomeFrame = requestAnimationFrame(() => {
        this.metronomeFrame = null;
        if (generation === this.metronomeGeneration && this.isMetronomePlaying && this.mode === 'wait') {
          this.onMetronomeTick(this.metronomeDisplayTick);
        }
      });
    }
  }

  tempoDuration() {
    return ((this.notes[this.currentIndex]?.duration || 1) * 4 * 60000) / this.tempoBPM;
  }

  openTempoWindow(start, now) {
    this.tempoWindowStart = start;
    this.tempoWindowEnd = start + this.tempoDuration();
    this.noteWindowPlayed = false;
    this.tempoWindowStatus = null;
    this.notesPlayed++;
    // A late callback still accounts for every judgment window, but not old clicks.
    if (now - start < (this.tempoWindowEnd - start) / 2) {
      this.playClickSound(this.currentIndex % 4 === 0);
      this.tempoDisplayTick = this.currentIndex;
    }
  }

  setTempoMark(status) {
    if (this.tempoWindowStatus === status) return;
    this.tempoWindowStatus = status;
    this.tempoMarks.set(this.currentIndex, status);
  }

  reserveTempoWindow() {
    if (!this.isTempoPlaying) return;
    if (this.tempoTimer !== null) clearTimeout(this.tempoTimer);
    const version = ++this.tempoTimerVersion;
    const generation = this.metronomeGeneration;
    this.tempoTimer = setTimeout(() => {
      if (version !== this.tempoTimerVersion || generation !== this.metronomeGeneration || !this.isTempoPlaying) return;
      this.tempoTimer = null;
      this.tempoModeMetronomeStep();
    }, Math.max(0, this.tempoWindowEnd - performance.now()));
  }

  publishTempoCue() {
    if (!this.isTempoPlaying || this.tempoCueIndex === this.currentIndex) return;
    const generation = this.metronomeGeneration;
    this.tempoCueIndex = this.currentIndex;
    // Reserve the deadline first; this callback only updates text and key classes.
    this.publishStats();
    if (generation === this.metronomeGeneration && this.isTempoPlaying) {
      this.onTargetChanged?.(this.notes[this.currentIndex], { deferLayout: true });
    }
  }

  queueTempoDisplay() {
    if (this.tempoFrame !== null || !this.isTempoPlaying) return;
    const generation = this.metronomeGeneration;
    this.tempoFrame = requestAnimationFrame(() => {
      const active = () => generation === this.metronomeGeneration && this.isTempoPlaying;
      if (!active()) return;
      this.tempoFrame = null;
      const marks = [...this.tempoMarks];
      this.tempoMarks.clear();
      const tick = this.tempoDisplayTick;
      this.tempoDisplayTick = null;
      for (const [index, status] of marks) this.markNoteElement(status, index);
      this.publishStats();
      if (!active()) return;
      const remaining = Math.max(0, this.tempoWindowEnd - performance.now());
      if (this.tempoDisplayedIndex !== this.currentIndex) {
        this.tempoDisplayedIndex = this.currentIndex;
        this.tempoDisplayedDeadline = this.tempoWindowEnd;
        this.highlightTargetNote(remaining);
      } else if (this.tempoDisplayedDeadline !== this.tempoWindowEnd) {
        this.tempoDisplayedDeadline = this.tempoWindowEnd;
        this.retimeTempoCursor(remaining);
      }
      if (active() && tick !== null) this.onMetronomeTick?.(tick);
    });
  }

  retimeTempoCursor(durationMs) {
    if (!this.cursorEl || !this.tempoCursorDestination) return;
    // Freeze the interpolated position, then continue to the existing destination.
    // Scoring alone never enters this path or measures the score layout again.
    const current = getComputedStyle(this.cursorEl);
    const position = { left: current.left, top: current.top, height: current.height };
    this.cursorEl.style.transition = 'none';
    Object.assign(this.cursorEl.style, position);
    this.cursorEl.offsetHeight;
    this.cursorEl.style.transition = `left ${durationMs}ms linear, top 0.3s ease-out, height 0.3s ease-out, opacity 0.25s ease`;
    Object.assign(this.cursorEl.style, this.tempoCursorDestination);
  }

  finishTempo() {
    if (this.tempoResultSent) return;
    this.tempoResultSent = true;
    const marks = [...this.tempoMarks];
    const stats = { accuracy: this.accuracy, totalNotes: this.notes.length };
    this.stopMetronome();
    // Final UI has no subsequent judgment deadline to delay.
    for (const [index, status] of marks) this.markNoteElement(status, index);
    this.publishStats();
    this.cursorEl?.classList.remove('active');
    document.querySelectorAll(`#${this.containerId} .abcjs-target`).forEach(el => el.classList.remove('abcjs-target'));
    this.onTargetChanged?.(null);
    this.onSongFinished?.(stats);
  }

  syncTempoClock(now) {
    if (!this.isTempoPlaying || this.tempoWindowEnd === null) return false;
    let changed = false;
    while (now >= this.tempoWindowEnd) {
      const end = this.tempoWindowEnd;
      if (!this.noteWindowPlayed) this.setTempoMark('wrong');
      this.currentIndex++;
      this.calculateAccuracy();
      changed = true;
      if (this.currentIndex >= this.notes.length) {
        this.finishTempo();
        return true;
      }
      this.openTempoWindow(end, now);
    }
    return changed;
  }

  // Judgment deadlines are independent of the coalesced score/cursor display.
  tempoModeMetronomeStep() {
    if (!this.isMetronomePlaying || !this.isTempoPlaying || this.mode !== 'tempo') return;
    const now = performance.now();
    if (this.currentIndex >= this.notes.length) {
      this.finishTempo();
      return;
    }
    if (this.tempoWindowStart === null) this.openTempoWindow(now, now);
    this.syncTempoClock(now);
    if (!this.isTempoPlaying) return;
    this.reserveTempoWindow();
    this.publishTempoCue();
    this.queueTempoDisplay();
  }

  // --- AUTO-PLAY DEMO ENGINE ---
  startDemoPlay() {
    this.stopMetronome();
    this.stopDemoPlay();
    
    this.isDemoPlaying = true;
    this.resetInputHistory();
    this.currentIndex = 0;
    this.notesPlayed = 0;
    this.correctNotesPlayed = 0;
    this.accuracy = 100;
    
    this.updateStats();
    
    const targetNote = this.notes[0];
    const durationMs = targetNote ? (targetNote.duration * 4 * 60000) / this.tempoBPM : 0;
    this.highlightTargetNote(durationMs);
    
    this.demoPlayStep();
  }

  stopDemoPlay() {
    this.isDemoPlaying = false;
    if (this.tempoTimer) {
      clearTimeout(this.tempoTimer);
      this.tempoTimer = null;
    }
    if (this.cursorEl) {
      this.cursorEl.classList.remove("active");
    }
  }

  demoPlayStep() {
    if (!this.isDemoPlaying) return;
    
    if (this.currentIndex >= this.notes.length) {
      this.stopDemoPlay();
      if (this.onSongFinished) {
        this.onSongFinished({
          accuracy: 100,
          totalNotes: this.notes.length,
          isDemo: true
        });
      }
      return;
    }

    const targetNote = this.notes[this.currentIndex];
    const isStrong = (this.currentIndex % 4 === 0);
    this.playClickSound(isStrong);
    
    if (this.onMetronomeTick) {
      this.onMetronomeTick(this.currentIndex);
    }
    
    // Beat length timing window (multiply by 4 to map whole notes back to standard quarter note beats)
    const durationMs = (targetNote.duration * 4 * 60000) / this.tempoBPM;

    // Trigger demo play callback to main.js for virtual piano rolls
    if (this.onDemoPlayNote) {
      this.onDemoPlayNote(targetNote.midi, durationMs);
    }
    
    this.markNoteElement("correct"); // Visual neon green correct tick in demo
    
    this.tempoTimer = setTimeout(() => {
      this.currentIndex++;
      this.updateStats();
      
      // Pass the next note's duration to make the playhead cursor slide smoothly without stopping
      if (this.currentIndex < this.notes.length) {
        const nextNote = this.notes[this.currentIndex];
        const nextDurationMs = (nextNote.duration * 4 * 60000) / this.tempoBPM;
        this.highlightTargetNote(nextDurationMs);
      } else {
        this.highlightTargetNote();
      }
      
      this.demoPlayStep();
    }, durationMs);
  }
}
