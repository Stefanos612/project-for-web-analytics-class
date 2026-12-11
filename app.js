(() => {
  'use strict';

      const persisted = loadPersisted();

      const state = {
        lang: persisted?.lang === 'en' ? 'en' : 'el',
        screen: 'screen0',
        navStack: [],
        authPanel: null, // 'signin' | 'signup' | null
        authDraft: { signinIdentifier: '', signinPassword: '', signupName: '', signupEmail: '', signupPassword: '' },
        profile: persisted?.profile || null,
        accounts: Array.isArray(persisted?.accounts) ? persisted.accounts : [],
        saveVehicleToProfile: Boolean(persisted?.profile?.savedVehicle),
        showHistory: false,
        openHelp: {},
        vinClearedNotice: false,
        vehicle: {
          vin: '',
          make: '',
          model: '',
          engine: '',
          trans: '',
          year: '',
          mileage: ''
        },
        zones: [],
        locationUnknown: false,
        when: [],
        what: [],
        activeEvidenceTool: null, // null | 'image' | 'audio' | 'file' | 'text'
        audio: {
          status: 'idle', // 'idle' | 'recording_live' | 'recording_sim' | 'ready'
          source: null, // 'live' | 'sim'
          sampleId: 'brake_squeal',
          seconds: 0,
          url: null,
          fallbackUsed: false
        },
        photo: {
          status: 'idle', // 'idle' | 'cam_live' | 'cam_sim' | 'ready'
          source: null, // 'live' | 'sim'
          sampleId: 'fluid_photo',
          dataUrl: null,
          fallbackUsed: false
        },
        fileAttachment: null, // { kind: 'image'|'audio', name, sizeKb, url, simulated }
        freeText: '',
        diagnosis: null,
        whyExpanded: false,
        techExpanded: false,
        bookings: {}, // workshopId -> { dayIdx, slotIdx }
        reportSaved: false
      };

      let audioInterval = null;
      let mediaRecorder = null;
      let audioChunks = [];
      let activeAudioStream = null;
      let activeVideoStream = null;
      let toastTimer = null;

      function t() {
        return I18N[state.lang];
      }

      function savePersisted() {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({
            lang: state.lang,
            profile: state.profile,
            accounts: state.accounts
          }));
        } catch {
          // Ignore storage quota errors
        }
      }

      function esc(str) {
        return String(str ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function fmtInt(n) {
        return Number(n).toLocaleString(state.lang === 'el' ? 'el-GR' : 'en-US');
      }

      function fmtRange(min, max) {
        const a = fmtInt(min);
        const b = fmtInt(max);
        return state.lang === 'el' ? `${a}–${b} €` : `€${a}–€${b}`;
      }

      function fmtDist(km) {
        return state.lang === 'el'
          ? `${String(km).replace('.', ',')} ${t().unitKm}`
          : `${km} ${t().unitKm}`;
      }

      function showToast(msg) {
        const box = document.getElementById('toast-box');
        box.textContent = msg;
        box.classList.remove('hidden');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => box.classList.add('hidden'), 3200);
      }

      function stopMediaStreams() {
        clearInterval(audioInterval);
        audioInterval = null;
        if (mediaRecorder && mediaRecorder.state === 'recording') {
          try { mediaRecorder.stop(); } catch {}
        }
        mediaRecorder = null;
        if (activeAudioStream) {
          activeAudioStream.getTracks().forEach(tr => tr.stop());
          activeAudioStream = null;
        }
        if (activeVideoStream) {
          activeVideoStream.getTracks().forEach(tr => tr.stop());
          activeVideoStream = null;
        }
      }

      function goTo(screenId, pushHistory = true) {
        stopMediaStreams();
        if (state.audio.status === 'recording_live' || state.audio.status === 'recording_sim') {
          state.audio.status = 'idle';
          state.audio.seconds = 0;
        }
        if (state.photo.status === 'cam_live' || state.photo.status === 'cam_sim') {
          state.photo.status = 'idle';
        }
        if (pushHistory && state.screen !== screenId) {
          state.navStack.push(state.screen);
        }
        state.screen = screenId;
        closeModal();
        render();
        document.getElementById('screen-root').scrollTop = 0;
      }

      function goBack() {
        stopMediaStreams();
        if (state.audio.status === 'recording_live' || state.audio.status === 'recording_sim') {
          state.audio.status = 'idle';
          state.audio.seconds = 0;
        }
        if (state.photo.status === 'cam_live' || state.photo.status === 'cam_sim') {
          state.photo.status = 'idle';
        }
        const prev = state.navStack.pop();
        state.screen = prev || 'screen0';
        closeModal();
        render();
        document.getElementById('screen-root').scrollTop = 0;
      }

      function emptyVehicle() {
        return {
          vin: '',
          make: '',
          model: '',
          engine: '',
          trans: '',
          year: '',
          mileage: ''
        };
      }

      function resetCheckSession() {
        stopMediaStreams();
        if (state.audio.url && state.audio.url.startsWith('blob:')) {
          try { URL.revokeObjectURL(state.audio.url); } catch {}
        }
        if (state.fileAttachment?.url && state.fileAttachment.url.startsWith('blob:')) {
          try { URL.revokeObjectURL(state.fileAttachment.url); } catch {}
        }
        state.vinClearedNotice = false;
        state.vehicle = emptyVehicle();
        state.zones = [];
        state.locationUnknown = false;
        state.when = [];
        state.what = [];
        state.activeEvidenceTool = null;
        state.audio = { status: 'idle', source: null, sampleId: 'brake_squeal', seconds: 0, url: null, fallbackUsed: false };
        state.photo = { status: 'idle', source: null, sampleId: 'fluid_photo', dataUrl: null, fallbackUsed: false };
        state.fileAttachment = null;
        state.freeText = '';
        state.diagnosis = null;
        state.whyExpanded = false;
        state.techExpanded = false;
        state.bookings = {};
        state.reportSaved = false;
      }

      function startNewCheck() {
        resetCheckSession();
        state.navStack = ['screen0'];
        goTo('screen1', false);
      }

      function getYearBounds() {
        const v = state.vehicle;
        const modelSpec = (v.make && v.model && CATALOG[v.make]?.[v.model]) ? CATALOG[v.make][v.model] : null;
        return modelSpec ? { min: modelSpec.years[0], max: modelSpec.years[1] } : { min: 2005, max: 2026 };
      }

      function getVehicleSummary() {
        const v = state.vehicle;
        const parts = [];
        const base = [v.make, v.model && v.model !== 'unknown' ? v.model : ''].filter(Boolean).join(' ');
        if (base) parts.push(base);
        if (v.engine && v.engine !== 'unknown') parts.push(v.engine);
        if (v.trans && v.trans !== 'unknown') parts.push(t().transNames[v.trans] || v.trans);
        if (v.year && v.year !== 'unknown') parts.push(v.year);
        return parts.join(' · ');
      }

      function canProceedVehicle() {
        return Boolean(state.vehicle.make.trim() && state.vehicle.model.trim());
      }

      function renderTopBar() {
        const bar = document.getElementById('top-bar');
        const lang = state.lang;
        const prof = state.profile;
        const profName = prof ? (prof.nameByLang ? prof.nameByLang[lang] : prof.name) : '';

        bar.innerHTML = `
          <div class="flex items-center gap-2 min-w-0">
            <div class="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center shrink-0">
              <svg class="w-4 h-4 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M13 10V3L4 14h7v7l9-11h-7z"></path>
              </svg>
            </div>
            <div class="min-w-0">
              <div class="text-sm font-bold text-white tracking-tight leading-none">${esc(t().brand)}</div>
              ${profName ? `<div class="text-[10px] text-cyan-400 truncate mt-0.5">${esc(profName)}</div>` : ''}
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <div class="inline-flex rounded-lg bg-slate-900 border border-slate-700 p-0.5 text-[11px] font-bold" role="group">
              <button type="button" data-lang="el" class="px-2 py-1 rounded-md transition-colors ${lang === 'el' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'}">ΕΛ</button>
              <button type="button" data-lang="en" class="px-2 py-1 rounded-md transition-colors ${lang === 'en' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'}">EN</button>
            </div>
          </div>
        `;

        bar.querySelectorAll('[data-lang]').forEach(btn => {
          btn.addEventListener('click', () => {
            state.lang = btn.getAttribute('data-lang');
            document.documentElement.lang = state.lang;
            savePersisted();
            closeModal();
            render();
          });
        });
      }

      function renderBackBtn(labelOverride) {
        return `
          <button type="button" id="btn-back" class="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-white transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"></path>
            </svg>
            <span>${esc(labelOverride || t().back)}</span>
          </button>
        `;
      }

      function renderScreen0() {
        const d = t();
        const panel = state.authPanel;
        const prof = state.profile;
        const profName = prof ? (prof.nameByLang ? prof.nameByLang[state.lang] : prof.name) : '';
        const primaryCtaLabel = prof ? d.continueUser : d.continueGuest;

        return `
          <div class="min-h-full flex flex-col items-center justify-between text-center pt-4">
            <div class="my-auto w-full max-w-[330px] space-y-5">
              <div class="space-y-3">
                <div class="w-12 h-12 rounded-2xl bg-cyan-500/12 border border-cyan-500/30 flex items-center justify-center mx-auto">
                  <svg class="w-6 h-6 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path>
                  </svg>
                </div>
                <h1 class="text-2xl font-bold text-white tracking-tight">${esc(d.brand)}</h1>
                <p class="text-sm text-slate-300 leading-relaxed">${esc(d.homeLead)}</p>
              </div>

              ${prof ? `
                <div class="rounded-xl bg-slate-900/90 border border-cyan-500/35 p-3 flex items-center justify-between gap-3 text-left">
                  <div class="min-w-0">
                    <div class="text-xs font-semibold text-white truncate">${esc(profName)}</div>
                    <div class="text-[11px] text-slate-400 truncate">${esc(prof.email)}</div>
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    <button type="button" id="btn-enter-profile" class="px-2.5 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold hover:bg-cyan-400 transition-colors">${esc(d.s1Title)}</button>
                    <button type="button" id="btn-signout" class="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs hover:text-white">${esc(d.signOut)}</button>
                  </div>
                </div>
              ` : ''}

              <div class="space-y-2.5">
                <button type="button" id="btn-primary-start" class="w-full py-3.5 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition-colors shadow-[0_0_24px_rgba(6,182,212,0.22)]">
                  ${esc(primaryCtaLabel)}
                </button>
                <div class="grid grid-cols-2 gap-2.5">
                  <button type="button" id="btn-open-signin" class="py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors ${panel === 'signin' ? 'bg-slate-800 border-cyan-500/60 text-cyan-300' : 'bg-slate-900/80 border-slate-700 text-slate-200 hover:border-slate-500'}">
                    ${esc(d.signIn)}
                  </button>
                  <button type="button" id="btn-open-signup" class="py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors ${panel === 'signup' ? 'bg-slate-800 border-cyan-500/60 text-cyan-300' : 'bg-slate-900/80 border-slate-700 text-slate-200 hover:border-slate-500'}">
                    ${esc(d.signUp)}
                  </button>
                </div>
              </div>

              ${panel === 'signin' ? `
                <form id="form-signin" class="rounded-2xl bg-slate-900/95 border border-slate-700 p-4 space-y-3 text-left" novalidate>
                  <div class="flex items-center justify-between">
                    <h2 class="text-sm font-bold text-white">${esc(d.signInTitle)}</h2>
                    <button type="button" id="btn-close-auth" class="text-xs text-slate-400 hover:text-white">${esc(d.close)}</button>
                  </div>
                  <p class="text-xs text-slate-400">${esc(d.signInDesc)}</p>
                  <div>
                    <label class="block text-[11px] font-semibold text-slate-300 mb-1" for="signin-identifier">${esc(d.identifierLabel)}</label>
                    <input id="signin-identifier" type="text" autocomplete="username" value="${esc(state.authDraft.signinIdentifier)}" placeholder="${esc(d.identifierPlaceholder)}" class="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-cyan-500">
                  </div>
                  <div>
                    <label class="block text-[11px] font-semibold text-slate-300 mb-1" for="signin-password">${esc(d.passwordLabel)}</label>
                    <input id="signin-password" type="password" autocomplete="current-password" value="${esc(state.authDraft.signinPassword)}" placeholder="${esc(d.passwordPlaceholder)}" class="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-cyan-500">
                  </div>
                  <p id="signin-err" class="hidden text-xs text-rose-400"></p>
                  <button type="submit" class="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold hover:bg-cyan-400 transition-colors">
                    ${esc(d.signInSubmitBtn)}
                  </button>
                  <div class="pt-2 border-t border-slate-800 space-y-2">
                    <p class="text-[11px] text-slate-400">${esc(d.demoBoxDesc)}</p>
                    <button type="button" id="btn-confirm-demo" class="w-full py-2 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 text-xs font-bold hover:bg-cyan-500/25 transition-colors">
                      ${esc(d.loadDemoBtn)}
                    </button>
                  </div>
                </form>
              ` : ''}

              ${panel === 'signup' ? `
                <form id="form-signup" class="rounded-2xl bg-slate-900/95 border border-slate-700 p-4 space-y-3 text-left" novalidate>
                  <div class="flex items-center justify-between">
                    <h2 class="text-sm font-bold text-white">${esc(d.signUpTitle)}</h2>
                    <button type="button" id="btn-close-auth" class="text-xs text-slate-400 hover:text-white">${esc(d.close)}</button>
                  </div>
                  <p class="text-xs text-slate-400">${esc(d.signUpDesc)}</p>
                  <div>
                    <label class="block text-[11px] font-semibold text-slate-300 mb-1" for="signup-name">${esc(d.nameLabel)}</label>
                    <input id="signup-name" type="text" autocomplete="name" value="${esc(state.authDraft.signupName)}" placeholder="${esc(d.namePlaceholder)}" class="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-cyan-500">
                  </div>
                  <div>
                    <label class="block text-[11px] font-semibold text-slate-300 mb-1" for="signup-email">${esc(d.emailLabel)}</label>
                    <input id="signup-email" type="email" autocomplete="email" value="${esc(state.authDraft.signupEmail)}" placeholder="${esc(d.emailPlaceholder)}" class="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-cyan-500">
                  </div>
                  <div>
                    <label class="block text-[11px] font-semibold text-slate-300 mb-1" for="signup-password">${esc(d.passwordLabel)}</label>
                    <input id="signup-password" type="password" autocomplete="new-password" value="${esc(state.authDraft.signupPassword)}" placeholder="${esc(d.passwordPlaceholder)}" class="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-cyan-500">
                  </div>
                  <p id="signup-err" class="hidden text-xs text-rose-400"></p>
                  <button type="submit" class="w-full py-2.5 rounded-xl bg-cyan-500/20 border border-cyan-500/50 text-cyan-300 text-xs font-bold hover:bg-cyan-500/30 transition-colors">
                    ${esc(d.createProfileBtn)}
                  </button>
                </form>
              ` : ''}
            </div>

            <p class="mt-6 w-full max-w-[330px] text-[11px] text-slate-400 leading-relaxed border-t border-slate-800/90 pt-3.5">
              ${esc(d.prototypeNote)}
            </p>
          </div>
        `;
      }

      function bindScreen0() {
        document.getElementById('btn-primary-start').addEventListener('click', () => {
          state.authPanel = null;
          if (!state.profile) {
            state.profile = null;
            savePersisted();
          }
          startNewCheck();
        });

        const enterBtn = document.getElementById('btn-enter-profile');
        if (enterBtn) {
          enterBtn.addEventListener('click', () => {
            startNewCheck();
          });
        }

        const resetAuthDraft = () => {
          state.authDraft = { signinIdentifier: '', signinPassword: '', signupName: '', signupEmail: '', signupPassword: '' };
        };

        const signOutBtn = document.getElementById('btn-signout');
        if (signOutBtn) {
          signOutBtn.addEventListener('click', () => {
            state.profile = null;
            state.saveVehicleToProfile = false;
            resetAuthDraft();
            savePersisted();
            render();
          });
        }

        document.getElementById('btn-open-signin').addEventListener('click', () => {
          state.authPanel = state.authPanel === 'signin' ? null : 'signin';
          render();
        });

        document.getElementById('btn-open-signup').addEventListener('click', () => {
          state.authPanel = state.authPanel === 'signup' ? null : 'signup';
          render();
        });

        const closeAuth = document.getElementById('btn-close-auth');
        if (closeAuth) {
          closeAuth.addEventListener('click', () => {
            state.authPanel = null;
            resetAuthDraft();
            render();
          });
        }

        const signinForm = document.getElementById('form-signin');
        if (signinForm) {
          const signinIdInput = document.getElementById('signin-identifier');
          const signinPwInput = document.getElementById('signin-password');
          signinIdInput.addEventListener('input', () => {
            state.authDraft.signinIdentifier = signinIdInput.value;
          });
          signinPwInput.addEventListener('input', () => {
            state.authDraft.signinPassword = signinPwInput.value;
          });

          signinForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const identifier = signinIdInput.value.trim();
            const password = signinPwInput.value;
            const errEl = document.getElementById('signin-err');

            if (!identifier || !password) {
              errEl.textContent = t().signInValidationEmpty;
              errEl.classList.remove('hidden');
              return;
            }

            const idNorm = identifier.toLowerCase();
            const matched = state.accounts.find(acc => {
              const matchName = String(acc.name || '').trim().toLowerCase() === idNorm;
              const matchEmail = String(acc.email || '').trim().toLowerCase() === idNorm;
              return (matchName || matchEmail) && acc.password === password;
            });

            if (!matched) {
              errEl.textContent = t().signInInvalid;
              errEl.classList.remove('hidden');
              return;
            }

            state.profile = {
              ...matched,
              history: Array.isArray(matched.history) ? [...matched.history] : []
            };
            state.saveVehicleToProfile = Boolean(state.profile.savedVehicle);
            state.authPanel = null;
            resetAuthDraft();
            savePersisted();
            startNewCheck();
          });
        }

        const demoBtn = document.getElementById('btn-confirm-demo');
        if (demoBtn) {
          demoBtn.addEventListener('click', () => {
            state.profile = makeDemoProfile();
            state.saveVehicleToProfile = false;
            state.authPanel = null;
            resetAuthDraft();
            savePersisted();
            startNewCheck();
          });
        }

        const signupForm = document.getElementById('form-signup');
        if (signupForm) {
          const signupNameInput = document.getElementById('signup-name');
          const signupEmailInput = document.getElementById('signup-email');
          const signupPwInput = document.getElementById('signup-password');
          signupNameInput.addEventListener('input', () => {
            state.authDraft.signupName = signupNameInput.value;
          });
          signupEmailInput.addEventListener('input', () => {
            state.authDraft.signupEmail = signupEmailInput.value;
          });
          signupPwInput.addEventListener('input', () => {
            state.authDraft.signupPassword = signupPwInput.value;
          });

          signupForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const name = signupNameInput.value.trim();
            const email = signupEmailInput.value.trim();
            const password = signupPwInput.value;
            const errEl = document.getElementById('signup-err');

            if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 4) {
              errEl.textContent = t().authValidation;
              errEl.classList.remove('hidden');
              return;
            }

            const exists = state.accounts.some(acc =>
              String(acc.email || '').trim().toLowerCase() === email.toLowerCase() ||
              String(acc.name || '').trim().toLowerCase() === name.toLowerCase()
            );

            if (exists) {
              errEl.textContent = t().accountExists;
              errEl.classList.remove('hidden');
              return;
            }

            const newAccount = {
              mode: 'local',
              name,
              email,
              password,
              savedVehicle: null,
              history: []
            };

            state.accounts = [...state.accounts, newAccount];
            state.profile = { ...newAccount };
            state.saveVehicleToProfile = false;
            state.authPanel = null;
            resetAuthDraft();
            savePersisted();
            startNewCheck();
          });
        }
      }

      function helpIconBtn(key) {
        const active = Boolean(state.openHelp[key]);
        return `
          <button type="button" data-help="${key}" class="w-5 h-5 rounded-full border text-[11px] font-bold inline-flex items-center justify-center transition-colors ${active ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300' : 'bg-slate-800 border-slate-600 text-slate-300 hover:border-cyan-400 hover:text-cyan-300'}" aria-expanded="${active}">i</button>
        `;
      }

      function renderScreen1() {
        const d = t();
        const v = state.vehicle;
        const prof = state.profile;
        const makes = Object.keys(CATALOG);
        const makeModels = (v.make && CATALOG[v.make]) ? Object.keys(CATALOG[v.make]) : [];
        const modelSpec = (v.make && v.model && CATALOG[v.make]?.[v.model]) ? CATALOG[v.make][v.model] : null;
        const engineOptions = modelSpec
          ? modelSpec.engines
          : (v.make && CATALOG[v.make]
              ? [...new Set(Object.values(CATALOG[v.make]).flatMap(m => m.engines))]
              : []);
        const yearBounds = getYearBounds();
        const yearDisplay = v.year && v.year !== 'unknown' ? v.year : '';

        const transOptions = modelSpec ? modelSpec.trans : ['manual', 'automatic'];
        const ready = canProceedVehicle();

        return `
          <div class="space-y-4">
            <div>
              ${renderBackBtn()}
              <h1 class="text-xl font-bold text-white">${esc(d.s1Title)}</h1>
              <p class="text-xs text-slate-400 mt-0.5">${esc(d.s1Sub)}</p>
            </div>

            ${prof ? `
              <div class="rounded-xl bg-slate-900/90 border border-slate-700/90 p-3 space-y-2.5">
                ${prof.savedVehicle ? `
                  <div class="space-y-1">
                    <button type="button" id="btn-quick-fill" class="w-full py-2 px-3 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 text-xs font-bold hover:bg-cyan-500/25 transition-colors text-left flex items-center justify-between gap-2">
                      <span>${esc(d.quickFillBtn)}</span>
                      <span class="text-[11px] font-medium text-slate-200">${esc(prof.savedVehicle.make)} ${esc(prof.savedVehicle.model)}</span>
                    </button>
                    <p class="text-[11px] text-slate-400">${esc(d.quickFillNote)}</p>
                  </div>
                ` : ''}
                <button type="button" id="btn-toggle-history" class="w-full flex items-center justify-between text-xs font-semibold text-slate-200 hover:text-cyan-300 pt-1">
                  <span>${esc(d.historyToggle)} (${prof.history.length})</span>
                  <span class="text-slate-400">${state.showHistory ? '▲' : '▼'}</span>
                </button>
                ${state.showHistory ? `
                  <div class="pt-1 space-y-2 border-t border-slate-800">
                    ${prof.history.length === 0 ? `<p class="text-xs text-slate-400">${esc(d.historyEmpty)}</p>` : prof.history.map(item => {
                      const scenName = d.scenarios[item.scenarioId]?.name || item.scenarioId;
                      const dateTxt = item.dateByLang ? item.dateByLang[state.lang] : item.date;
                      const dotColor = item.traffic === 'red' ? 'bg-rose-500' : item.traffic === 'amber' ? 'bg-amber-500' : 'bg-emerald-500';
                      const milTxt = item.mileage ? `${fmtInt(item.mileage)} ${d.unitKm}` : d.whyNoMileage;
                      return `
                        <div class="rounded-lg bg-slate-950/80 border border-slate-800 p-2.5 space-y-1">
                          <div class="flex items-center justify-between gap-2">
                            <span class="text-xs font-bold text-white truncate">${esc(item.vehicleLabel)}</span>
                            <span class="text-[10px] text-slate-400 shrink-0">${esc(dateTxt)}</span>
                          </div>
                          <div class="flex items-center gap-1.5 text-[11px] text-slate-300">
                            <span class="w-2 h-2 rounded-full ${dotColor}"></span>
                            <span>${esc(scenName)}</span>
                          </div>
                          <div class="text-[10px] text-slate-400">${esc(milTxt)}</div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                ` : ''}
              </div>
            ` : ''}

            <!-- VIN block -->
            <div class="rounded-xl bg-slate-900/75 border border-slate-800 p-3.5 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <label for="inp-vin" class="text-xs font-semibold text-slate-200">
                  ${esc(d.vinLabel)} <span class="text-slate-400 font-normal">(${esc(d.vinOptional)})</span>
                </label>
                ${helpIconBtn('vin')}
              </div>
              ${state.openHelp.vin ? `
                <div class="rounded-lg bg-slate-950 border border-cyan-500/30 p-2.5 text-xs text-slate-300 space-y-1">
                  <div class="font-bold text-cyan-300">${esc(d.vinHelpTitle)}</div>
                  <p class="leading-relaxed">${esc(d.vinHelpBody)}</p>
                </div>
              ` : ''}
              <input id="inp-vin" type="text" maxlength="17" value="${esc(v.vin)}" placeholder="${esc(d.vinPlaceholder)}" class="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono uppercase text-white outline-none focus:border-cyan-500">
              <p id="vin-cleared-note" class="${state.vinClearedNotice ? '' : 'hidden'} text-[11px] text-slate-400">${esc(d.vinClearedNotice)}</p>
              <div class="space-y-1.5">
                <div class="text-[10px] font-semibold text-slate-400">${esc(d.demoVinsLabel)}</div>
                <div class="grid grid-cols-1 gap-1.5">
                  ${Object.values(DEMO_VINS).map(dv => `
                    <button type="button" data-demo-vin="${dv.vin}" aria-pressed="${v.vin === dv.vin}" class="px-2.5 py-2 rounded-lg border text-left transition-colors ${v.vin === dv.vin ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-200' : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'}">
                      <div class="font-mono text-[11px] font-bold">${dv.vin}</div>
                      <div class="text-[11px] text-slate-400">${esc(dv.make)} · ${esc(dv.model)} · ${esc(dv.engine)} · ${esc(d.transNames[dv.trans])} · ${dv.year}</div>
                    </button>
                  `).join('')}
                </div>
              </div>
            </div>

            <!-- Make & Model -->
            <div class="grid grid-cols-2 gap-2.5">
              <div class="rounded-xl bg-slate-900/75 border border-slate-800 p-3">
                <label class="block text-[11px] font-semibold text-slate-300 mb-1" for="field-make">${esc(d.makeLabel)}</label>
                <select id="field-make" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-cyan-500">
                  <option value="">${esc(d.selectPlaceholder)}</option>
                  ${makes.map(mk => `<option value="${esc(mk)}" ${v.make === mk ? 'selected' : ''}>${esc(mk)}</option>`).join('')}
                </select>
              </div>

              <div class="rounded-xl bg-slate-900/75 border border-slate-800 p-3">
                <label class="block text-[11px] font-semibold text-slate-300 mb-1" for="field-model">${esc(d.modelLabel)}</label>
                <select id="field-model" ${!v.make ? 'disabled' : ''} class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white disabled:text-slate-500 outline-none focus:border-cyan-500">
                  <option value="">${esc(d.selectPlaceholder)}</option>
                  ${makeModels.map(md => `<option value="${esc(md)}" ${v.model === md ? 'selected' : ''}>${esc(md)}</option>`).join('')}
                  ${v.make ? `<option value="unknown" ${v.model === 'unknown' ? 'selected' : ''}>${esc(d.unknown)}</option>` : ''}
                </select>
              </div>
            </div>

            <!-- Engine & Transmission -->
            <div class="grid grid-cols-2 gap-2.5">
              <div class="rounded-xl bg-slate-900/75 border border-slate-800 p-3 space-y-1.5">
                <div class="flex items-center justify-between gap-1">
                  <label class="text-[11px] font-semibold text-slate-300" for="field-engine">${esc(d.engineLabel)}</label>
                  ${helpIconBtn('engine')}
                </div>
                <select id="field-engine" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-cyan-500">
                  <option value="">${esc(d.selectPlaceholder)}</option>
                  ${engineOptions.map(en => `<option value="${esc(en)}" ${v.engine === en ? 'selected' : ''}>${esc(en)}</option>`).join('')}
                  <option value="unknown" ${v.engine === 'unknown' ? 'selected' : ''}>${esc(d.unknown)}</option>
                </select>
              </div>

              <div class="rounded-xl bg-slate-900/75 border border-slate-800 p-3 space-y-1.5">
                <div class="flex items-center justify-between gap-1">
                  <label class="text-[11px] font-semibold text-slate-300" for="field-trans">${esc(d.transLabel)}</label>
                  ${helpIconBtn('trans')}
                </div>
                <select id="field-trans" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-cyan-500">
                  <option value="">${esc(d.selectPlaceholder)}</option>
                  ${transOptions.map(tr => `<option value="${tr}" ${v.trans === tr ? 'selected' : ''}>${esc(d.transNames[tr])}</option>`).join('')}
                  <option value="unknown" ${v.trans === 'unknown' ? 'selected' : ''}>${esc(d.unknown)}</option>
                </select>
              </div>
            </div>

            ${state.openHelp.engine ? `
              <div class="rounded-lg bg-slate-950 border border-cyan-500/30 p-2.5 text-xs text-slate-300 space-y-1">
                <div class="font-bold text-cyan-300">${esc(d.engineHelpTitle)}</div>
                <p class="leading-relaxed">${esc(d.engineHelpBody)}</p>
              </div>
            ` : ''}

            ${state.openHelp.trans ? `
              <div class="rounded-lg bg-slate-950 border border-cyan-500/30 p-2.5 text-xs text-slate-300 space-y-1">
                <div class="font-bold text-cyan-300">${esc(d.transHelpTitle)}</div>
                <p class="leading-relaxed">${esc(d.transHelpBody)}</p>
              </div>
            ` : ''}

            <!-- Year & Mileage -->
            <div class="grid grid-cols-2 gap-2.5">
              <div class="rounded-xl bg-slate-900/75 border border-slate-800 p-3">
                <label class="block text-[11px] font-semibold text-slate-300 mb-1" for="field-year">${esc(d.yearLabel)}</label>
                <div class="flex items-stretch bg-slate-950 border border-slate-700 rounded-lg overflow-hidden focus-within:border-cyan-500">
                  <input id="field-year" type="number" min="${yearBounds.min}" max="${yearBounds.max}" step="1" inputmode="numeric" value="${esc(yearDisplay)}" placeholder="—" class="no-spinner w-full min-w-0 bg-transparent px-2.5 py-1.5 text-xs text-white outline-none">
                  <div class="flex flex-col border-l border-slate-700 shrink-0 w-7">
                    <button type="button" id="btn-year-up" aria-label="${esc(d.yearUpLabel)}" class="flex-1 flex items-center justify-center text-[9px] leading-none text-slate-300 hover:bg-slate-800 hover:text-cyan-300 transition-colors">▲</button>
                    <button type="button" id="btn-year-down" aria-label="${esc(d.yearDownLabel)}" class="flex-1 flex items-center justify-center text-[9px] leading-none text-slate-300 hover:bg-slate-800 hover:text-cyan-300 border-t border-slate-700 transition-colors">▼</button>
                  </div>
                </div>
              </div>

              <div class="rounded-xl bg-slate-900/75 border border-slate-800 p-3">
                <label class="block text-[11px] font-semibold text-slate-300 mb-1" for="field-mileage">${esc(d.mileageLabel)} (${esc(d.unitKm)})</label>
                <input id="field-mileage" type="number" min="0" inputmode="numeric" value="${esc(v.mileage)}" placeholder="${esc(d.mileagePlaceholder)}" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-500">
              </div>
            </div>

            <p class="text-[11px] text-slate-400 px-0.5">${esc(d.mileageHint)}</p>

            ${prof?.mode === 'local' ? `
              <label for="chk-save-vehicle" class="flex items-center gap-2.5 rounded-xl bg-slate-900/75 border border-slate-800 px-3 py-2.5 cursor-pointer select-none hover:border-slate-700 transition-colors">
                <input id="chk-save-vehicle" type="checkbox" ${state.saveVehicleToProfile ? 'checked' : ''} class="w-4 h-4 rounded border-slate-600 bg-slate-950 text-cyan-500 focus:ring-cyan-500 focus:ring-offset-0">
                <span class="text-xs font-medium text-slate-200">${esc(d.saveVehicleLabel)}</span>
              </label>
            ` : ''}

            <button type="button" id="btn-s1-next" ${ready ? '' : 'disabled'} class="w-full py-3.5 rounded-xl font-bold text-sm transition-colors ${ready ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(6,182,212,0.22)]' : 'bg-slate-800 text-slate-500 cursor-not-allowed'}">
              ${esc(d.s1Continue)}
            </button>
          </div>
        `;
      }

      function applyDemoVin(vinKey) {
        const dv = DEMO_VINS[vinKey];
        if (!dv) return;
        const keepMileage = state.vehicle.mileage;
        state.vehicle = {
          vin: dv.vin,
          make: dv.make,
          model: dv.model,
          engine: dv.engine,
          trans: dv.trans,
          year: dv.year,
          mileage: keepMileage
        };
        state.vinClearedNotice = false;
      }

      function syncVinClearedBanner() {
        const vinEl = document.getElementById('inp-vin');
        if (vinEl && vinEl.value !== state.vehicle.vin) {
          vinEl.value = state.vehicle.vin;
        }
        const noteEl = document.getElementById('vin-cleared-note');
        if (noteEl) {
          noteEl.classList.toggle('hidden', !state.vinClearedNotice);
        }
        document.querySelectorAll('[data-demo-vin]').forEach(btn => {
          const active = Boolean(state.vehicle.vin && btn.getAttribute('data-demo-vin') === state.vehicle.vin);
          btn.setAttribute('aria-pressed', String(active));
          btn.className = `px-2.5 py-2 rounded-lg border text-left transition-colors ${active ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-200' : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'}`;
        });
      }

      function clearVinOnUserEdit() {
        if (!state.vehicle.vin) return;
        state.vehicle.vin = '';
        state.vinClearedNotice = true;
        syncVinClearedBanner();
      }

      function bindScreen1() {
        document.getElementById('btn-back').addEventListener('click', goBack);

        document.querySelectorAll('[data-help]').forEach(btn => {
          btn.addEventListener('click', () => {
            const key = btn.getAttribute('data-help');
            state.openHelp[key] = !state.openHelp[key];
            render();
          });
        });

        const qf = document.getElementById('btn-quick-fill');
        if (qf && state.profile?.savedVehicle) {
          qf.addEventListener('click', () => {
            const sv = state.profile.savedVehicle;
            const keepMileage = state.vehicle.mileage;
            state.vehicle = {
              vin: sv.vin || '',
              make: sv.make,
              model: sv.model,
              engine: sv.engine,
              trans: sv.trans,
              year: sv.year,
              mileage: keepMileage
            };
            state.vinClearedNotice = false;
            render();
          });
        }

        const histBtn = document.getElementById('btn-toggle-history');
        if (histBtn) {
          histBtn.addEventListener('click', () => {
            state.showHistory = !state.showHistory;
            render();
          });
        }

        document.querySelectorAll('[data-demo-vin]').forEach(btn => {
          btn.addEventListener('click', () => {
            const vinKey = btn.getAttribute('data-demo-vin');
            if (state.vehicle.vin === vinKey) {
              state.vehicle = emptyVehicle();
              state.vinClearedNotice = false;
            } else {
              applyDemoVin(vinKey);
            }
            render();
          });
        });

        const vinInput = document.getElementById('inp-vin');
        vinInput.addEventListener('input', () => {
          const val = vinInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
          state.vehicle.vin = val;
          state.vinClearedNotice = false;
          if (DEMO_VINS[val]) {
            applyDemoVin(val);
            render();
          } else {
            syncVinClearedBanner();
          }
        });

        const makeEl = document.getElementById('field-make');
        const modelEl = document.getElementById('field-model');
        const nextBtn = document.getElementById('btn-s1-next');

        makeEl.addEventListener('change', () => {
          state.vehicle.make = makeEl.value;
          state.vehicle.model = '';
          state.vehicle.engine = '';
          state.vehicle.trans = '';
          state.vehicle.year = '';
          clearVinOnUserEdit();
          render();
        });

        modelEl.addEventListener('change', () => {
          state.vehicle.model = modelEl.value;
          state.vehicle.engine = '';
          state.vehicle.trans = '';
          state.vehicle.year = '';
          clearVinOnUserEdit();
          render();
        });

        document.getElementById('field-engine').addEventListener('change', (e) => {
          state.vehicle.engine = e.target.value;
          clearVinOnUserEdit();
        });

        document.getElementById('field-trans').addEventListener('change', (e) => {
          state.vehicle.trans = e.target.value;
          clearVinOnUserEdit();
        });

        const yearEl = document.getElementById('field-year');
        const stepYear = (delta) => {
          const { min, max } = getYearBounds();
          const parsed = parseInt(state.vehicle.year, 10);
          const nextYear = Number.isFinite(parsed)
            ? Math.min(max, Math.max(min, parsed + delta))
            : max;
          state.vehicle.year = String(nextYear);
          yearEl.value = state.vehicle.year;
          clearVinOnUserEdit();
        };

        document.getElementById('btn-year-up').addEventListener('click', () => stepYear(1));
        document.getElementById('btn-year-down').addEventListener('click', () => stepYear(-1));

        yearEl.addEventListener('input', () => {
          state.vehicle.year = yearEl.value.replace(/[^\d]/g, '').slice(0, 4);
          if (yearEl.value !== state.vehicle.year) yearEl.value = state.vehicle.year;
          clearVinOnUserEdit();
        });

        yearEl.addEventListener('blur', () => {
          if (!state.vehicle.year) return;
          const { min, max } = getYearBounds();
          const parsed = parseInt(state.vehicle.year, 10);
          if (!Number.isFinite(parsed)) {
            state.vehicle.year = '';
          } else {
            state.vehicle.year = String(Math.min(max, Math.max(min, parsed)));
          }
          yearEl.value = state.vehicle.year;
        });

        const milEl = document.getElementById('field-mileage');
        milEl.addEventListener('input', () => {
          const clean = milEl.value.replace(/[^\d]/g, '');
          if (milEl.value !== clean) milEl.value = clean;
          state.vehicle.mileage = clean;
        });

        const syncSavedVehicleToProfile = () => {
          if (state.profile?.mode !== 'local') return;
          if (state.saveVehicleToProfile) {
            if (!canProceedVehicle()) return;
            const v = state.vehicle;
            state.profile.savedVehicle = {
              vin: v.vin || '',
              make: v.make,
              model: v.model,
              engine: v.engine,
              trans: v.trans,
              year: v.year
            };
          } else {
            state.profile.savedVehicle = null;
          }
          state.accounts = state.accounts.map(acc =>
            acc.email === state.profile.email
              ? { ...acc, savedVehicle: state.profile.savedVehicle }
              : acc
          );
          savePersisted();
        };

        const chkSaveEl = document.getElementById('chk-save-vehicle');
        if (chkSaveEl) {
          chkSaveEl.addEventListener('change', () => {
            state.saveVehicleToProfile = chkSaveEl.checked;
            syncSavedVehicleToProfile();
            render();
          });
        }

        nextBtn.addEventListener('click', () => {
          if (!canProceedVehicle()) return;
          syncSavedVehicleToProfile();
          goTo('screen2');
        });
      }

      function renderScreen2() {
        const d = t();
        const isActive = (id) => state.zones.includes(id);
        const hasZones = state.zones.length > 0;

        return `
          <div class="space-y-4">
            <div class="flex items-start justify-between gap-2">
              <div>
                ${renderBackBtn()}
                <h1 class="text-xl font-bold text-white">${esc(d.s2Title)}</h1>
                <p class="text-xs text-slate-400 mt-0.5">${esc(d.s2Sub)}</p>
              </div>
              <span class="mt-6 shrink-0 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700 text-[11px] font-bold text-cyan-300">
                ${esc(d.zoneCounter(state.zones.length))}
              </span>
            </div>

            <!-- Top-down car wireframe -->
            <div class="relative w-full max-w-[240px] h-[400px] mx-auto bg-slate-900/50 rounded-2xl border border-slate-700 overflow-hidden flex items-center justify-center shadow-inner select-none">
              <svg class="absolute inset-0 w-full h-full text-slate-600 p-6 pointer-events-none" viewBox="0 0 200 400" fill="none" stroke="currentColor" stroke-width="3">
                <rect x="40" y="40" width="120" height="320" rx="25" />
                <path d="M50 110 L150 110 L135 160 L65 160 Z" fill="rgba(30,41,59,0.5)" />
                <path d="M50 290 L150 290 L135 240 L65 240 Z" fill="rgba(30,41,59,0.5)" />
                <line x1="100" y1="40" x2="100" y2="360" stroke-width="1" stroke-dasharray="5 5" opacity="0.5" />
              </svg>

              <!-- Body zones -->
              <button type="button" data-zone="engine" class="diagram-zone ${isActive('engine') ? 'active' : ''} absolute top-[20px] left-[35px] w-[170px] h-[90px] border-2 border-dashed border-slate-600 rounded-t-3xl rounded-b-md cursor-pointer z-10 flex items-center justify-center text-center px-3 text-[10px] font-semibold text-slate-200 hover:bg-slate-800/40">
                ${esc(d.zonesShort.engine)}
              </button>

              <button type="button" data-zone="underbody" class="diagram-zone ${isActive('underbody') ? 'active' : ''} absolute top-[120px] left-[45px] w-[150px] h-[160px] border-2 border-dashed border-slate-600 rounded-lg cursor-pointer z-10 flex items-center justify-center text-center px-3 text-[10px] font-semibold text-slate-200 hover:bg-slate-800/40">
                ${esc(d.zonesShort.underbody)}
              </button>

              <button type="button" data-zone="rear" class="diagram-zone ${isActive('rear') ? 'active' : ''} absolute top-[290px] left-[35px] w-[170px] h-[80px] border-2 border-dashed border-slate-600 rounded-b-3xl rounded-t-md cursor-pointer z-10 flex items-center justify-center text-center px-3 text-[10px] font-semibold text-slate-200 hover:bg-slate-800/40">
                ${esc(d.zonesShort.rear)}
              </button>

              <!-- 4 independent wheel rectangles + labels -->
              <button type="button" data-zone="wheel-fl" aria-label="${esc(d.zonesFull['wheel-fl'])}" class="wheel-btn ${isActive('wheel-fl') ? 'active' : ''} absolute top-[65px] left-[20px] w-[25px] h-[55px] bg-slate-800 rounded-md border border-slate-600 cursor-pointer z-20"></button>
              <span class="pointer-events-none absolute top-[124px] left-[4px] px-1 py-0.5 rounded bg-slate-950/85 text-[9px] font-bold leading-none z-20 ${isActive('wheel-fl') ? 'text-cyan-300' : 'text-slate-300'}">${esc(d.zonesShort['wheel-fl'])}</span>

              <button type="button" data-zone="wheel-fr" aria-label="${esc(d.zonesFull['wheel-fr'])}" class="wheel-btn ${isActive('wheel-fr') ? 'active' : ''} absolute top-[65px] right-[20px] w-[25px] h-[55px] bg-slate-800 rounded-md border border-slate-600 cursor-pointer z-20"></button>
              <span class="pointer-events-none absolute top-[124px] right-[4px] px-1 py-0.5 rounded bg-slate-950/85 text-[9px] font-bold leading-none z-20 ${isActive('wheel-fr') ? 'text-cyan-300' : 'text-slate-300'}">${esc(d.zonesShort['wheel-fr'])}</span>

              <button type="button" data-zone="wheel-rl" aria-label="${esc(d.zonesFull['wheel-rl'])}" class="wheel-btn ${isActive('wheel-rl') ? 'active' : ''} absolute top-[270px] left-[20px] w-[25px] h-[55px] bg-slate-800 rounded-md border border-slate-600 cursor-pointer z-20"></button>
              <span class="pointer-events-none absolute top-[251px] left-[4px] px-1 py-0.5 rounded bg-slate-950/85 text-[9px] font-bold leading-none z-20 ${isActive('wheel-rl') ? 'text-cyan-300' : 'text-slate-300'}">${esc(d.zonesShort['wheel-rl'])}</span>

              <button type="button" data-zone="wheel-rr" aria-label="${esc(d.zonesFull['wheel-rr'])}" class="wheel-btn ${isActive('wheel-rr') ? 'active' : ''} absolute top-[270px] right-[20px] w-[25px] h-[55px] bg-slate-800 rounded-md border border-slate-600 cursor-pointer z-20"></button>
              <span class="pointer-events-none absolute top-[251px] right-[4px] px-1 py-0.5 rounded bg-slate-950/85 text-[9px] font-bold leading-none z-20 ${isActive('wheel-rr') ? 'text-cyan-300' : 'text-slate-300'}">${esc(d.zonesShort['wheel-rr'])}</span>
            </div>

            ${state.zones.length >= 3 ? `
              <div class="rounded-lg bg-amber-500/12 border border-amber-500/40 px-3 py-2 text-xs font-semibold text-amber-200 flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-amber-400 shrink-0"></span>
                <span>${esc(d.tooManyZonesWarning)}</span>
              </div>
            ` : ''}

            <div class="min-h-[34px] flex flex-wrap gap-1.5 items-center">
              ${state.zones.map(z => `
                <button type="button" data-remove-zone="${z}" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/50 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25">
                  <span>${esc(d.zonesFull[z])}</span>
                  <span aria-hidden="true">×</span>
                </button>
              `).join('')}
            </div>

            <div class="space-y-2.5 pt-1">
              <button type="button" id="btn-s2-next" ${hasZones ? '' : 'disabled'} class="w-full py-3.5 rounded-xl font-bold text-sm transition-colors ${hasZones ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(6,182,212,0.22)]' : 'bg-slate-800 text-slate-500 cursor-not-allowed'}">
                ${esc(d.s2Continue)}
              </button>
              <button type="button" id="btn-no-idea" class="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-300 hover:text-white hover:border-slate-500 transition-colors">
                ${esc(d.noIdeaZone)}
              </button>
            </div>
          </div>
        `;
      }

      function bindScreen2() {
        document.getElementById('btn-back').addEventListener('click', goBack);

        document.querySelectorAll('[data-zone]').forEach(btn => {
          btn.addEventListener('click', () => {
            const z = btn.getAttribute('data-zone');
            state.locationUnknown = false;
            const idx = state.zones.indexOf(z);
            if (idx >= 0) {
              state.zones.splice(idx, 1);
            } else {
              state.zones.push(z);
            }
            render();
          });
        });

        document.querySelectorAll('[data-remove-zone]').forEach(btn => {
          btn.addEventListener('click', () => {
            const z = btn.getAttribute('data-remove-zone');
            state.zones = state.zones.filter(item => item !== z);
            render();
          });
        });

        document.getElementById('btn-s2-next').addEventListener('click', () => {
          if (state.zones.length === 0) return;
          state.locationUnknown = false;
          goTo('screen2b');
        });

        document.getElementById('btn-no-idea').addEventListener('click', () => {
          state.zones = [];
          state.locationUnknown = true;
          goTo('screen2b');
        });
      }

      function renderScreen2b() {
        const d = t();
        const hasAny = state.when.length > 0 || state.what.length > 0;

        return `
          <div class="space-y-5">
            <div>
              ${renderBackBtn()}
              <h1 class="text-xl font-bold text-white">${esc(d.s2bTitle)}</h1>
              <p class="text-xs text-slate-400 mt-0.5">${esc(d.s2bSub)}</p>
            </div>

            <div class="space-y-2.5">
              <h2 class="text-xs font-bold text-slate-200 border-l-2 border-cyan-500 pl-2">${esc(d.q1Title)}</h2>
              <div class="flex flex-wrap gap-2">
                ${WHEN_IDS.map(id => {
                  const on = state.when.includes(id);
                  return `<button type="button" data-when="${id}" class="px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${on ? 'bg-cyan-500/18 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'}">${esc(d.whenLabels[id])}</button>`;
                }).join('')}
              </div>
            </div>

            <div class="space-y-2.5">
              <h2 class="text-xs font-bold text-slate-200 border-l-2 border-cyan-500 pl-2">${esc(d.q2Title)}</h2>
              <div class="flex flex-wrap gap-2">
                ${WHAT_IDS.map(id => {
                  const on = state.what.includes(id);
                  return `<button type="button" data-what="${id}" class="px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${on ? 'bg-cyan-500/18 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'}">${esc(d.whatLabels[id])}</button>`;
                }).join('')}
              </div>
            </div>

            <button type="button" id="btn-s2b-next" ${hasAny ? '' : 'disabled'} class="w-full py-3.5 rounded-xl font-bold text-sm transition-colors ${hasAny ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(6,182,212,0.22)]' : 'bg-slate-800 text-slate-500 cursor-not-allowed'}">
              ${esc(d.s2bContinue)}
            </button>
          </div>
        `;
      }

      function bindScreen2b() {
        document.getElementById('btn-back').addEventListener('click', goBack);

        document.querySelectorAll('[data-when]').forEach(btn => {
          btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-when');
            state.when = state.when.includes(id) ? state.when.filter(x => x !== id) : [...state.when, id];
            render();
          });
        });

        document.querySelectorAll('[data-what]').forEach(btn => {
          btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-what');
            state.what = state.what.includes(id) ? state.what.filter(x => x !== id) : [...state.what, id];
            render();
          });
        });

        document.getElementById('btn-s2b-next').addEventListener('click', () => {
          if (state.when.length === 0 && state.what.length === 0) return;
          state.activeEvidenceTool = null;
          goTo('screen3');
        });
      }

      function applyTestCasePhoto() {
        state.photo.status = 'ready';
        state.photo.source = 'sim';
        state.photo.sampleId = 'fluid_photo';
        state.photo.dataUrl = getTestCaseImageUrl();
        state.photo.fallbackUsed = false;
      }

      function applySimPhotoPreset(sampleId) {
        const sid = PHOTO_SAMPLE_IDS.includes(sampleId) ? sampleId : 'fluid_photo';
        state.photo.status = 'ready';
        state.photo.source = 'sim';
        state.photo.sampleId = sid;
        state.photo.dataUrl = getSimPhotoUrl(sid);
        state.photo.fallbackUsed = false;
      }

      function applyTestCaseFile() {
        if (state.fileAttachment?.url && state.fileAttachment.url.startsWith('blob:')) {
          try { URL.revokeObjectURL(state.fileAttachment.url); } catch {}
        }
        state.fileAttachment = {
          kind: 'image',
          name: 'oil_leak.jpg',
          sizeKb: 184,
          url: getTestCaseImageUrl(),
          simulated: true
        };
      }

      function renderScreen3() {
        const d = t();
        const tool = state.activeEvidenceTool;
        const aud = state.audio;
        const pho = state.photo;
        const att = state.fileAttachment;
        const isRec = aud.status === 'recording_live' || aud.status === 'recording_sim';

        if (!tool) {
          const hasImg = pho.status === 'ready';
          const hasAud = aud.status === 'ready';
          const hasFile = Boolean(att);
          const hasText = Boolean(state.freeText.trim());

          return `
            <div class="min-h-full flex flex-col justify-between gap-4">
              <div>
                ${renderBackBtn()}
                <h1 class="text-xl font-bold text-white">${esc(d.s3Title)}</h1>
                <p class="text-xs text-slate-400 mt-0.5">${esc(d.s3Sub)}</p>
              </div>

              <div class="flex-1 flex items-center justify-center">
                <div class="grid grid-cols-2 gap-3 w-full">
                  <button type="button" data-ev-open="image" class="h-28 rounded-2xl border p-4 flex flex-col items-center justify-center gap-2 text-center transition-colors ${hasImg ? 'bg-cyan-500/12 border-cyan-500/60 text-cyan-200' : 'bg-slate-900/85 border-slate-700 text-slate-100 hover:border-cyan-500/50'}">
                    <svg class="w-5 h-5 ${hasImg ? 'text-cyan-300' : 'text-cyan-400'}" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"></path>
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"></path>
                    </svg>
                    <span class="text-xs font-bold">${esc(d.evBtnImage)}</span>
                  </button>

                  <button type="button" data-ev-open="audio" class="h-28 rounded-2xl border p-4 flex flex-col items-center justify-center gap-2 text-center transition-colors ${hasAud ? 'bg-cyan-500/12 border-cyan-500/60 text-cyan-200' : 'bg-slate-900/85 border-slate-700 text-slate-100 hover:border-cyan-500/50'}">
                    <svg class="w-5 h-5 ${hasAud ? 'text-cyan-300' : 'text-cyan-400'}" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11a7 7 0 01-14 0m7 7v4m-4 0h8m-4-18a3 3 0 00-3 3v5a3 3 0 006 0V7a3 3 0 00-3-3z"></path>
                    </svg>
                    <span class="text-xs font-bold">${esc(d.evBtnAudio)}</span>
                  </button>

                  <button type="button" data-ev-open="file" class="h-28 rounded-2xl border p-4 flex flex-col items-center justify-center gap-2 text-center transition-colors ${hasFile ? 'bg-cyan-500/12 border-cyan-500/60 text-cyan-200' : 'bg-slate-900/85 border-slate-700 text-slate-100 hover:border-cyan-500/50'}">
                    <svg class="w-5 h-5 ${hasFile ? 'text-cyan-300' : 'text-cyan-400'}" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"></path>
                    </svg>
                    <span class="text-xs font-bold">${esc(d.evBtnFile)}</span>
                  </button>

                  <button type="button" data-ev-open="text" class="h-28 rounded-2xl border p-4 flex flex-col items-center justify-center gap-2 text-center transition-colors ${hasText ? 'bg-cyan-500/12 border-cyan-500/60 text-cyan-200' : 'bg-slate-900/85 border-slate-700 text-slate-100 hover:border-cyan-500/50'}">
                    <svg class="w-5 h-5 ${hasText ? 'text-cyan-300' : 'text-cyan-400'}" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h8m-8 4h5m-7 6l-3 2V5a2 2 0 012-2h14a2 2 0 012 2v11a2 2 0 01-2 2H6z"></path>
                    </svg>
                    <span class="text-xs font-bold">${esc(d.evBtnText)}</span>
                  </button>
                </div>
              </div>

              <button type="button" id="btn-run-diag" class="w-full py-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition-colors shadow-[0_0_20px_rgba(6,182,212,0.22)]">
                ${esc(d.runDiagBtn)}
              </button>
            </div>
          `;
        }

        const toolTitle = tool === 'image'
          ? d.evBtnImage
          : tool === 'audio'
            ? d.evBtnAudio
            : tool === 'file'
              ? d.evBtnFile
              : d.evBtnText;

        return `
          <div class="space-y-4">
            <div>
              ${renderBackBtn(d.evBackToOptions)}
              <h1 class="text-xl font-bold text-white">${esc(toolTitle)}</h1>
            </div>

            <div class="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
              ${tool === 'audio' ? `
                <div class="h-16 flex items-end justify-center gap-1.5 ${isRec ? '' : 'eq-paused'}">
                  <div class="w-2.5 h-7 rounded-t bg-cyan-500 eq-bar eq-1"></div>
                  <div class="w-2.5 h-12 rounded-t bg-cyan-400 eq-bar eq-2"></div>
                  <div class="w-2.5 h-9 rounded-t bg-cyan-500 eq-bar eq-3"></div>
                  <div class="w-2.5 h-16 rounded-t bg-cyan-400 eq-bar eq-4"></div>
                  <div class="w-2.5 h-11 rounded-t bg-cyan-500 eq-bar eq-5"></div>
                  <div class="w-2.5 h-14 rounded-t bg-cyan-400 eq-bar eq-6"></div>
                  <div class="w-2.5 h-8 rounded-t bg-cyan-500 eq-bar eq-7"></div>
                  <div class="w-2.5 h-6 rounded-t bg-cyan-400 eq-bar eq-8"></div>
                </div>

                ${aud.status === 'idle' ? `
                  <p class="text-xs text-slate-300 text-center">${esc(d.audioIdle)}</p>
                  <div class="grid grid-cols-1 gap-2 pt-1">
                    <button type="button" id="btn-audio-start" class="py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold hover:bg-cyan-400 transition-colors">${esc(d.audioStart)}</button>
                    <button type="button" id="btn-audio-testcase" class="py-2.5 rounded-xl bg-slate-800 border border-cyan-500/40 text-cyan-300 text-xs font-bold hover:bg-slate-700 transition-colors">${esc(d.useTestCaseBtn)}</button>
                  </div>
                ` : ''}

                ${isRec ? `
                  <div class="text-center space-y-1">
                    <div class="text-xs font-bold text-rose-400">${esc(aud.status === 'recording_live' ? d.audioLiveLabel : d.audioSimLabel)}</div>
                    <div id="audio-timer" class="font-mono text-sm text-white">00:0${aud.seconds}</div>
                    ${aud.fallbackUsed ? `<p class="text-[11px] text-amber-300">${esc(d.audioFallbackNote)}</p>` : ''}
                  </div>
                  <button type="button" id="btn-audio-stop" class="w-full py-2.5 rounded-xl bg-rose-500 text-white text-xs font-bold hover:bg-rose-400 transition-colors">${esc(d.audioStop)}</button>
                ` : ''}

                ${aud.status === 'ready' ? `
                  <div class="rounded-xl bg-slate-950 border border-cyan-500/35 p-3 space-y-2">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-bold text-cyan-300">${esc(d.audioReadyLabel)}</span>
                      <button type="button" id="btn-audio-clear" class="text-[11px] text-slate-400 hover:text-white">${esc(d.audioClear)}</button>
                    </div>
                    <p class="text-xs text-slate-200">${esc(aud.source === 'sim' ? d.audioSamples[aud.sampleId] : d.audioLiveLabel)} · 00:0${aud.seconds}</p>
                    ${aud.fallbackUsed ? `<p class="text-[11px] text-amber-300">${esc(d.audioFallbackNote)}</p>` : ''}
                    ${aud.url ? `<audio controls src="${aud.url}" class="w-full h-9"></audio>` : ''}
                  </div>
                ` : ''}
              ` : ''}

              ${tool === 'image' ? `
                ${pho.status === 'idle' ? `
                  <p class="text-xs text-slate-300 text-center">${esc(d.photoIdle)}</p>
                  <div class="grid grid-cols-1 gap-2">
                    <button type="button" id="btn-cam-open" class="py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold hover:bg-cyan-400 transition-colors">${esc(d.photoOpenCam)}</button>
                    <button type="button" id="btn-photo-testcase" class="py-2.5 rounded-xl bg-slate-800 border border-cyan-500/40 text-cyan-300 text-xs font-bold hover:bg-slate-700 transition-colors">${esc(d.useTestCaseBtn)}</button>
                  </div>
                ` : ''}

                ${pho.status === 'cam_live' ? `
                  <video id="cam-video" autoplay playsinline muted class="w-full h-44 rounded-xl bg-black object-cover border border-slate-700"></video>
                  <button type="button" id="btn-cam-snap" class="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold hover:bg-cyan-400">${esc(d.photoCapture)}</button>
                ` : ''}

                ${pho.status === 'cam_sim' ? `
                  ${pho.fallbackUsed ? `<p class="text-[11px] text-amber-300">${esc(d.photoFallbackNote)}</p>` : ''}
                  <img src="${getSimPhotoUrl(pho.sampleId)}" alt="" class="w-full h-44 object-cover rounded-xl border border-slate-700">
                  <button type="button" id="btn-cam-freeze" class="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold hover:bg-cyan-400">${esc(d.photoFreezeSample)}</button>
                ` : ''}

                ${pho.status === 'ready' ? `
                  <img src="${pho.dataUrl || getSimPhotoUrl(pho.sampleId)}" alt="" class="w-full h-44 object-cover rounded-xl border border-cyan-500/40">
                  <div class="flex items-center justify-between gap-2 text-xs">
                    <span class="text-cyan-300 font-semibold">${esc(pho.source === 'sim' ? (d.photoSamples[pho.sampleId] || d.photoSamples.fluid_photo) : d.photoCapture)}</span>
                    <button type="button" id="btn-cam-retake" class="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 font-semibold hover:bg-slate-700">${esc(d.photoRetake)}</button>
                  </div>
                ` : ''}
              ` : ''}

              ${tool === 'file' ? `
                <div class="grid grid-cols-1 gap-2">
                  <label class="block w-full py-3 px-3 rounded-xl border border-dashed border-slate-600 bg-slate-950/80 text-center text-xs font-semibold text-slate-200 hover:border-cyan-400 cursor-pointer transition-colors">
                    <span>${esc(d.filePickLabel)}</span>
                    <input id="inp-file" type="file" accept="image/*,audio/*" class="sr-only">
                  </label>
                  <button type="button" id="btn-file-testcase" class="w-full py-2.5 rounded-xl bg-slate-800 border border-cyan-500/40 text-cyan-300 text-xs font-bold hover:bg-slate-700 transition-colors">
                    ${esc(d.useTestCaseFileBtn)}
                  </button>
                </div>
                ${att ? `
                  <div class="rounded-xl bg-slate-950 border border-cyan-500/35 p-3 space-y-2">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-bold text-white truncate">${esc(att.simulated ? d.fileSampleName : att.name)}</span>
                      <button type="button" id="btn-file-clear" class="text-[11px] text-slate-400 hover:text-white shrink-0">${esc(d.audioClear)}</button>
                    </div>
                    <div class="text-[11px] text-cyan-300">${esc(att.simulated ? d.fileSimulatedTag : d.fileRealTag)}</div>
                    ${att.kind === 'image' && att.url ? `<img src="${att.url}" alt="" class="w-full h-44 object-cover rounded-lg border border-slate-800">` : ''}
                    ${att.kind === 'audio' && att.url ? `<audio controls src="${att.url}" class="w-full h-9"></audio>` : ''}
                  </div>
                ` : ''}
              ` : ''}

              ${tool === 'text' ? `
                <div class="space-y-2.5">
                  <label for="inp-freetext" class="block text-xs font-semibold text-slate-200">${esc(d.freeTextLabel)}</label>
                  <textarea id="inp-freetext" rows="5" placeholder="${esc(d.freeTextPlaceholder)}" class="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-cyan-500 resize-none">${esc(state.freeText)}</textarea>
                  <button type="button" id="btn-text-testcase" class="w-full py-2.5 rounded-xl bg-slate-800 border border-cyan-500/40 text-cyan-300 text-xs font-bold hover:bg-slate-700 transition-colors">
                    ${esc(d.useTestCaseBtn)}
                  </button>
                </div>
              ` : ''}
            </div>

            <button type="button" id="btn-ev-done" class="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-colors">
              ${esc(d.evBackToOptions)}
            </button>
          </div>
        `;
      }

      function returnToEvidenceHub() {
        stopMediaStreams();
        if (state.audio.status === 'recording_live' || state.audio.status === 'recording_sim') {
          state.audio.status = 'idle';
          state.audio.seconds = 0;
        }
        if (state.photo.status === 'cam_live' || state.photo.status === 'cam_sim') {
          state.photo.status = 'idle';
        }
        state.activeEvidenceTool = null;
        render();
      }

      function startSimAudio(fallbackUsed) {
        stopMediaStreams();
        state.audio.status = 'recording_sim';
        state.audio.source = 'sim';
        state.audio.seconds = 0;
        state.audio.url = null;
        state.audio.fallbackUsed = fallbackUsed;
        render();

        audioInterval = setInterval(() => {
          state.audio.seconds += 1;
          const timerEl = document.getElementById('audio-timer');
          if (timerEl) timerEl.textContent = `00:0${state.audio.seconds}`;
          if (state.audio.seconds >= 4) {
            clearInterval(audioInterval);
            audioInterval = null;
            state.audio.status = 'ready';
            render();
          }
        }, 850);
      }

      function bindScreen3() {
        document.getElementById('btn-back').addEventListener('click', () => {
          if (state.activeEvidenceTool) {
            returnToEvidenceHub();
            return;
          }
          goBack();
        });

        document.querySelectorAll('[data-ev-open]').forEach(btn => {
          btn.addEventListener('click', () => {
            state.activeEvidenceTool = btn.getAttribute('data-ev-open');
            render();
          });
        });

        const doneBtn = document.getElementById('btn-ev-done');
        if (doneBtn) {
          doneBtn.addEventListener('click', returnToEvidenceHub);
        }

        const audTestCaseBtn = document.getElementById('btn-audio-testcase');
		if (audTestCaseBtn) {
			audTestCaseBtn.addEventListener('click', () => {
				stopMediaStreams();
				state.audio.status = 'ready';
				state.audio.source = 'sim';
				state.audio.sampleId = 'brake_squeal';
				state.audio.seconds = 4;
				state.audio.url = null;
				state.audio.fallbackUsed = false;
				render();
			});
		}

        const audStart = document.getElementById('btn-audio-start');
        if (audStart) {
          audStart.addEventListener('click', async () => {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
              startSimAudio(true);
              return;
            }
            try {
              const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
              activeAudioStream = stream;
              audioChunks = [];
              state.audio.status = 'recording_live';
              state.audio.source = 'live';
              state.audio.seconds = 0;
              state.audio.fallbackUsed = false;

              if (typeof MediaRecorder !== 'undefined') {
                mediaRecorder = new MediaRecorder(stream);
                mediaRecorder.ondataavailable = (ev) => {
                  if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
                };
                mediaRecorder.onstop = () => {
                  if (audioChunks.length > 0) {
                    const blob = new Blob(audioChunks, { type: mediaRecorder?.mimeType || 'audio/webm' });
                    state.audio.url = URL.createObjectURL(blob);
                  }
                  state.audio.status = 'ready';
                  render();
                };
                mediaRecorder.start();
              }
              render();
              audioInterval = setInterval(() => {
                state.audio.seconds += 1;
                const timerEl = document.getElementById('audio-timer');
                if (timerEl) timerEl.textContent = `00:0${state.audio.seconds}`;
                if (state.audio.seconds >= 4) {
                  if (mediaRecorder && mediaRecorder.state === 'recording') {
                    mediaRecorder.stop();
                  } else {
                    stopMediaStreams();
                    state.audio.status = 'ready';
                    render();
                  }
                }
              }, 1000);
            } catch {
              startSimAudio(true);
            }
          });
        }

        const audStop = document.getElementById('btn-audio-stop');
        if (audStop) {
          audStop.addEventListener('click', () => {
            if (mediaRecorder && mediaRecorder.state === 'recording') {
              mediaRecorder.stop();
              if (activeAudioStream) {
                activeAudioStream.getTracks().forEach(tr => tr.stop());
                activeAudioStream = null;
              }
              clearInterval(audioInterval);
              audioInterval = null;
              return;
            }
            stopMediaStreams();
            state.audio.seconds = Math.max(1, state.audio.seconds);
            state.audio.status = 'ready';
            render();
          });
        }

        const audClear = document.getElementById('btn-audio-clear');
        if (audClear) {
          audClear.addEventListener('click', () => {
            if (state.audio.url && state.audio.url.startsWith('blob:')) {
              try { URL.revokeObjectURL(state.audio.url); } catch {}
            }
            state.audio.status = 'idle';
            state.audio.source = null;
            state.audio.seconds = 0;
            state.audio.url = null;
            state.audio.fallbackUsed = false;
            render();
          });
        }

        const photoTestCaseBtn = document.getElementById('btn-photo-testcase');
        if (photoTestCaseBtn) {
          photoTestCaseBtn.addEventListener('click', () => {
            applyTestCasePhoto();
            render();
          });
        }

        const camOpen = document.getElementById('btn-cam-open');
        if (camOpen) {
          camOpen.addEventListener('click', async () => {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
              state.photo.status = 'cam_sim';
              state.photo.source = 'sim';
              state.photo.sampleId = state.photo.sampleId || 'fluid_photo';
              state.photo.fallbackUsed = true;
              render();
              return;
            }
            try {
              const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
              activeVideoStream = stream;
              state.photo.status = 'cam_live';
              state.photo.source = 'live';
              state.photo.fallbackUsed = false;
              render();
              const vid = document.getElementById('cam-video');
              if (vid) { vid.srcObject = stream; vid.play().catch(() => {}); }
            } catch {
              state.photo.status = 'cam_sim';
              state.photo.source = 'sim';
              state.photo.sampleId = state.photo.sampleId || 'fluid_photo';
              state.photo.fallbackUsed = true;
              render();
            }
          });
        }

        const camSnap = document.getElementById('btn-cam-snap');
        if (camSnap) {
          camSnap.addEventListener('click', () => {
            const vid = document.getElementById('cam-video');
            if (vid && vid.videoWidth) {
              const canvas = document.createElement('canvas');
              canvas.width = vid.videoWidth;
              canvas.height = vid.videoHeight;
              canvas.getContext('2d').drawImage(vid, 0, 0);
              state.photo.dataUrl = canvas.toDataURL('image/jpeg', 0.85);
            }
            stopMediaStreams();
            state.photo.status = 'ready';
            state.photo.source = 'live';
            render();
          });
        }

        const camFreeze = document.getElementById('btn-cam-freeze');
        if (camFreeze) {
          camFreeze.addEventListener('click', () => {
            applySimPhotoPreset(state.photo.sampleId || 'fluid_photo');
            render();
          });
        }

        const camRetake = document.getElementById('btn-cam-retake');
        if (camRetake) {
          camRetake.addEventListener('click', () => {
            state.photo.status = 'idle';
            state.photo.dataUrl = null;
            render();
          });
        }

        const fileTestCaseBtn = document.getElementById('btn-file-testcase');
        if (fileTestCaseBtn) {
          fileTestCaseBtn.addEventListener('click', () => {
            applyTestCaseFile();
            render();
          });
        }

        const fileInput = document.getElementById('inp-file');
        if (fileInput) {
          fileInput.addEventListener('change', () => {
            const file = fileInput.files?.[0];
            if (!file) return;
            if (state.fileAttachment?.url && state.fileAttachment.url.startsWith('blob:')) {
              try { URL.revokeObjectURL(state.fileAttachment.url); } catch {}
            }
            const url = URL.createObjectURL(file);
            state.fileAttachment = {
              kind: file.type.startsWith('audio/') ? 'audio' : 'image',
              name: file.name,
              sizeKb: Math.max(1, Math.round(file.size / 1024)),
              url,
              simulated: false
            };
            render();
          });
        }

        const fileClear = document.getElementById('btn-file-clear');
        if (fileClear) {
          fileClear.addEventListener('click', () => {
            if (state.fileAttachment?.url && state.fileAttachment.url.startsWith('blob:')) {
              try { URL.revokeObjectURL(state.fileAttachment.url); } catch {}
            }
            state.fileAttachment = null;
            render();
          });
        }

        const freeEl = document.getElementById('inp-freetext');
        if (freeEl) {
          freeEl.addEventListener('input', () => {
            state.freeText = freeEl.value;
          });
        }

        const textTestCaseBtn = document.getElementById('btn-text-testcase');
        if (textTestCaseBtn) {
          textTestCaseBtn.addEventListener('click', () => {
            const sampleText = t().testCaseFreeText;
            state.freeText = sampleText;
            if (freeEl) {
              freeEl.value = sampleText;
            }
          });
        }

        let isAnalyzing = false;
        const runBtn = document.getElementById('btn-run-diag');
        if (runBtn) {
          runBtn.addEventListener('click', () => {
            if (isAnalyzing) return;
            isAnalyzing = true;
            runBtn.disabled = true;
            runBtn.classList.add('opacity-60', 'cursor-not-allowed');

            const d = t();
            const veh = getVehicleSummary();
            const overlay = document.getElementById('scan-overlay');
            overlay.innerHTML = `
              <div class="w-24 h-24 relative border-2 border-cyan-500/35 rounded-full flex items-center justify-center mb-5 overflow-hidden">
                <svg class="w-10 h-10 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2z"></path>
                </svg>
                <div class="absolute inset-x-0 h-1 bg-cyan-400 shadow-[0_0_12px_#22d3ee] animate-scan"></div>
              </div>
              <div class="text-base font-bold text-white">${esc(d.analyzingTitle)}</div>
              <p class="text-xs text-slate-300 mt-2 max-w-[270px] leading-relaxed">${esc(d.analyzingSub(veh))}</p>
            `;
            overlay.classList.remove('hidden');
            overlay.classList.add('flex');

            setTimeout(() => {
              overlay.classList.add('hidden');
              overlay.classList.remove('flex');
              state.diagnosis = computeDiagnosis(state);
              state.whyExpanded = false;
              state.techExpanded = false;
              state.reportSaved = false;
              isAnalyzing = false;
              goTo('screen4');
            }, 950);
          });
        }
      }

      function trafficClasses(traffic) {
        if (traffic === 'red') {
          return {
            wrap: 'bg-rose-500/14 border-rose-500/50',
            dot: 'bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.75)]',
            title: 'text-rose-300'
          };
        }
        if (traffic === 'amber') {
          return {
            wrap: 'bg-amber-500/14 border-amber-500/50',
            dot: 'bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.75)]',
            title: 'text-amber-300'
          };
        }
        return {
          wrap: 'bg-emerald-500/14 border-emerald-500/50',
          dot: 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.75)]',
          title: 'text-emerald-300'
        };
      }

      function gatherEvidenceNotes() {
        const d = t();
        const items = [];
        if (state.audio.status === 'ready') {
          items.push(state.audio.source === 'sim' ? d.audioSamples[state.audio.sampleId] : d.audioLiveLabel);
        }
        if (state.photo.status === 'ready') {
          items.push(state.photo.source === 'sim' ? (d.photoSamples[state.photo.sampleId] || d.photoSamples.fluid_photo) : d.photoCapture);
        }
        if (state.fileAttachment) {
          items.push(state.fileAttachment.simulated ? d.fileSampleName : state.fileAttachment.name);
        }
        if (state.freeText.trim()) {
          items.push(`«${state.freeText.trim()}»`);
        }
        return items;
      }

      function renderScreen4() {
        if (!state.diagnosis) state.diagnosis = computeDiagnosis(state);
        const d = t();
        const diag = state.diagnosis;
        const scen = d.scenarios[diag.scenarioId];
        const tc = trafficClasses(diag.traffic);
        const trInfo = d.traffic[diag.traffic];
        const cost = SCENARIO_COSTS[diag.scenarioId];
        const totalMin = cost.parts[0] + cost.labor[0];
        const totalMax = cost.parts[1] + cost.labor[1];
        const pcts = SCENARIO_CAUSES[diag.scenarioId];

        const zoneTxt = state.zones.length > 0
          ? state.zones.map(z => d.zonesFull[z]).join(', ')
          : d.summaryUnknownLoc;
        const sympTxt = [
          ...state.when.map(id => d.whenLabels[id]),
          ...state.what.map(id => d.whatLabels[id])
        ].join(', ');
        const evList = gatherEvidenceNotes();
        const evTxt = evList.length > 0 ? evList.join(' · ') : d.whyNoEvidence;
        const milTxt = diag.mileage !== null ? `${fmtInt(diag.mileage)} ${d.unitKm}` : d.whyNoMileage;

        return `
          <div class="space-y-4">
            ${renderBackBtn()}

            <!-- Traffic light top-most -->
            <div class="rounded-2xl border p-3.5 flex items-start gap-3 ${tc.wrap}">
              <span class="w-3.5 h-3.5 rounded-full mt-1 shrink-0 ${tc.dot}"></span>
              <div class="space-y-1">
                <div class="text-sm font-bold ${tc.title}">${esc(trInfo.title)}</div>
                <p class="text-xs text-slate-200 leading-relaxed">${esc(trInfo.desc)}</p>
              </div>
            </div>

            <!-- Vehicle + primary scenario -->
            <div class="space-y-0.5">
              <div class="text-xs text-cyan-300 font-semibold">${esc(getVehicleSummary())}</div>
              <h1 class="text-xl font-bold text-white">${esc(scen.name)}</h1>
            </div>

            <!-- Why this appeared -->
            <div class="rounded-2xl bg-slate-900/85 border border-slate-800 overflow-hidden">
              <button type="button" id="btn-toggle-why" class="w-full px-3.5 py-3 text-left text-xs font-bold text-white flex items-center justify-between gap-2 hover:bg-slate-800/50 transition-colors" aria-expanded="${state.whyExpanded}">
                <span>${esc(d.whyTitle)}</span>
                <span>${state.whyExpanded ? '▲' : '▼'}</span>
              </button>
              ${state.whyExpanded ? `
                <div class="px-3.5 pb-3.5 pt-2.5 space-y-2 text-xs border-t border-slate-800">
                  <div class="space-y-1 text-slate-300">
                    <div><span class="text-slate-400">${esc(d.whyZones)}:</span> ${esc(zoneTxt)}</div>
                    <div><span class="text-slate-400">${esc(d.whySymptoms)}:</span> ${esc(sympTxt)}</div>
                    <div><span class="text-slate-400">${esc(d.whyEvidence)}:</span> ${esc(evTxt)}</div>
                    <div><span class="text-slate-400">${esc(d.whyMileage)}:</span> ${esc(milTxt)}</div>
                  </div>
                  ${state.zones.length >= 3 ? `<p class="text-[11px] font-semibold text-amber-300 pt-1">${esc(d.tooManyZonesWarning)}</p>` : ''}
                  ${diag.tieBreakUsed ? `<p class="text-[11px] text-amber-300 pt-1">${esc(d.whyPriorityNote)}</p>` : ''}
                </div>
              ` : ''}
            </div>

            <!-- Likely causes summing to 100% -->
            <div class="rounded-2xl bg-slate-900/85 border border-slate-800 p-3.5 space-y-2.5">
              <div class="text-xs font-bold text-white">${esc(d.causesTitle)}</div>
              <div class="space-y-2.5">
                ${scen.causes.map((label, idx) => `
                  <div class="space-y-1">
                    <div class="flex items-start justify-between gap-2 text-xs">
                      <span class="text-slate-200">${esc(label)}</span>
                      <span class="font-bold text-cyan-300 shrink-0">${pcts[idx]}%</span>
                    </div>
                    <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div class="h-full bg-cyan-500 rounded-full" style="width: ${pcts[idx]}%"></div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>

            <!-- Cost ranges -->
            <div class="grid grid-cols-2 gap-2.5">
              <div class="rounded-2xl bg-slate-900/85 border border-slate-800 p-3 space-y-1.5">
                <div class="text-[11px] font-semibold text-slate-400">${esc(d.costNowTitle)}</div>
                <div class="text-base font-bold text-white">${esc(fmtRange(totalMin, totalMax))}</div>
                <div class="text-[11px] text-slate-300">${esc(d.costParts)}: ${esc(fmtRange(cost.parts[0], cost.parts[1]))}</div>
                <div class="text-[11px] text-slate-300">${esc(d.costLabor)}: ${esc(fmtRange(cost.labor[0], cost.labor[1]))}</div>
              </div>
              <div class="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-3 space-y-1.5">
                <div class="text-[11px] font-semibold text-rose-300">${esc(d.costIgnoredTitle)}</div>
                <div class="text-base font-bold text-white">${esc(fmtRange(cost.ignored[0], cost.ignored[1]))}</div>
              </div>
            </div>

            <!-- Collapsed technical explanation -->
            <div class="rounded-2xl bg-slate-900/75 border border-slate-800 overflow-hidden">
              <button type="button" id="btn-toggle-tech" class="w-full px-3.5 py-3 text-left text-xs font-semibold text-cyan-300 flex items-center justify-between gap-2 hover:bg-slate-800/50 transition-colors" aria-expanded="${state.techExpanded}">
                <span>${esc(state.techExpanded ? d.techToggleOpen : d.techToggleClosed)}</span>
                <span>${state.techExpanded ? '▲' : '▼'}</span>
              </button>
              ${state.techExpanded ? `
                <div class="px-3.5 pb-3.5 pt-1 space-y-2.5 text-xs border-t border-slate-800">
                  <div>
                    <div class="font-bold text-white mb-0.5">${esc(d.techWhatLabel)}</div>
                    <p class="text-slate-300 leading-relaxed">${esc(scen.whatItDoes)}</p>
                  </div>
                  <div>
                    <div class="font-bold text-white mb-0.5">${esc(d.techWhyLabel)}</div>
                    <p class="text-slate-300 leading-relaxed">${esc(scen.whyItFails)}</p>
                  </div>
                </div>
              ` : ''}
            </div>

            <p class="text-[11px] text-slate-400">${esc(d.diagDisclaimer)}</p>

            <div class="space-y-2">
              <button type="button" id="btn-to-plan" class="w-full py-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition-colors">
                ${esc(d.toPlanBtn)}
              </button>
              <button type="button" id="btn-new-check" class="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs font-semibold hover:bg-slate-800 transition-colors">
                ${esc(d.newCheckBtn)}
              </button>
            </div>
          </div>
        `;
      }

      function bindScreen4() {
        document.getElementById('btn-back').addEventListener('click', goBack);
        document.getElementById('btn-toggle-why').addEventListener('click', () => {
          state.whyExpanded = !state.whyExpanded;
          render();
        });
        document.getElementById('btn-toggle-tech').addEventListener('click', () => {
          state.techExpanded = !state.techExpanded;
          render();
        });
        document.getElementById('btn-to-plan').addEventListener('click', () => goTo('screen5'));
        document.getElementById('btn-new-check').addEventListener('click', startNewCheck);
      }

      function buildReportText() {
        const d = t();
        const diag = state.diagnosis;
        const scen = d.scenarios[diag.scenarioId];
        const trInfo = d.traffic[diag.traffic];
        const cost = SCENARIO_COSTS[diag.scenarioId];
        const totalMin = cost.parts[0] + cost.labor[0];
        const totalMax = cost.parts[1] + cost.labor[1];
        const milTxt = diag.mileage !== null ? `${fmtInt(diag.mileage)} ${d.unitKm}` : d.whyNoMileage;
        const symp = [
          ...state.when.map(id => d.whenLabels[id]),
          ...state.what.map(id => d.whatLabels[id])
        ].join(', ');
        return [
          `${d.brand} — ${getVehicleSummary()}`,
          trInfo.title,
          `${scen.name} · ${fmtRange(totalMin, totalMax)}`,
          `${d.whyMileage}: ${milTxt}`,
          `${d.whySymptoms}: ${symp}`
        ].join('\n');
      }

      function openModal(html, onBind) {
        const root = document.getElementById('modal-root');
        root.innerHTML = `
          <div class="w-full rounded-2xl bg-slate-900 border border-slate-700 p-4 shadow-2xl space-y-3">
            ${html}
          </div>
        `;
        root.classList.remove('hidden');
        root.classList.add('flex');
        if (onBind) onBind(root);
      }

      function closeModal() {
        const root = document.getElementById('modal-root');
        root.classList.add('hidden');
        root.classList.remove('flex');
        root.innerHTML = '';
      }

      function saveReportIntoProfile() {
        if (!state.profile || !state.diagnosis) return;
        const now = new Date();
        const item = {
          id: `hist-${Date.now()}`,
          dateByLang: {
            el: now.toLocaleDateString('el-GR', { day: 'numeric', month: 'short', year: 'numeric' }),
            en: now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
          },
          vehicleLabel: getVehicleSummary(),
          scenarioId: state.diagnosis.scenarioId,
          traffic: state.diagnosis.traffic,
          mileage: state.diagnosis.mileage
        };
        state.profile.history = [item, ...state.profile.history];
        if (state.profile.mode === 'local') {
          state.accounts = state.accounts.map(acc =>
            acc.email === state.profile.email ? { ...acc, history: state.profile.history } : acc
          );
        }
        state.reportSaved = true;
        savePersisted();
      }

      function renderScreen5() {
        if (!state.diagnosis) state.diagnosis = computeDiagnosis(state);
        const d = t();
        const diag = state.diagnosis;
        const scen = d.scenarios[diag.scenarioId];
        const steps = scen.steps[diag.traffic];
        const tc = trafficClasses(diag.traffic);
        const trInfo = d.traffic[diag.traffic];

        return `
          <div class="space-y-4">
            ${renderBackBtn()}

            <div class="rounded-2xl border p-3.5 flex items-start gap-3 ${tc.wrap}">
              <span class="w-3.5 h-3.5 rounded-full mt-0.5 shrink-0 ${tc.dot}"></span>
              <div class="space-y-1">
                <div class="text-xs font-bold ${tc.title}">${esc(trInfo.title)}</div>
                ${diag.traffic === 'red' ? `<p class="text-xs text-slate-200 leading-relaxed">${esc(trInfo.desc)}</p>` : ''}
              </div>
            </div>

            <div>
              <h1 class="text-xl font-bold text-white">${esc(d.s5Title)}</h1>
              <p class="text-xs text-slate-400 mt-0.5">${esc(d.s5Sub)}</p>
            </div>

            <ol class="space-y-2.5">
              ${steps.map((step, i) => `
                <li class="flex items-start gap-3 rounded-xl bg-slate-900/80 border border-slate-800 p-3">
                  <span class="w-6 h-6 rounded-full bg-slate-800 border border-cyan-500/40 text-cyan-300 text-xs font-bold flex items-center justify-center shrink-0">${i + 1}</span>
                  <span class="text-xs text-slate-200 leading-relaxed">${esc(step)}</span>
                </li>
              `).join('')}
            </ol>

            <div class="space-y-2 pt-1">
              <button type="button" id="btn-see-workshops" class="w-full py-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition-colors shadow-[0_0_20px_rgba(6,182,212,0.22)]">
                ${esc(d.seeWorkshopsBtn)}
              </button>
              <button type="button" id="btn-save-report" ${state.reportSaved ? 'disabled' : ''} class="w-full py-3 rounded-xl font-bold text-xs transition-colors ${state.reportSaved ? 'bg-slate-800/60 text-slate-500 cursor-not-allowed' : 'bg-slate-800 hover:bg-slate-700 text-white'}">
                ${esc(d.saveReportBtn)}
              </button>
              <button type="button" id="btn-copy-summary" class="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs transition-colors">
                ${esc(d.copySummaryBtn)}
              </button>
              ${state.reportSaved ? `<p class="text-xs text-cyan-300 text-center">${esc(d.savedReportDone)}</p>` : ''}
              <button type="button" id="btn-plan-new" class="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs font-semibold hover:bg-slate-800 transition-colors">
                ${esc(d.newCheckBtn)}
              </button>
            </div>
          </div>
        `;
      }

      function copyText(text) {
        function fallbackCopy(val) {
          const ta = document.createElement('textarea');
          ta.value = val;
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); } catch {}
          document.body.removeChild(ta);
        }

        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
          return;
        }
        fallbackCopy(text);
      }

      function bindScreen5() {
        document.getElementById('btn-back').addEventListener('click', goBack);

        document.getElementById('btn-see-workshops').addEventListener('click', () => {
          goTo('screen6');
        });

        document.getElementById('btn-save-report').addEventListener('click', () => {
          if (state.reportSaved) return;
          if (state.profile) {
            saveReportIntoProfile();
            render();
            showToast(t().savedReportDone);
            return;
          }
          const d = t();
          openModal(`
            <div class="flex items-center justify-between">
              <div class="text-sm font-bold text-white">${esc(d.guestSaveTitle)}</div>
              <button type="button" id="modal-close" class="text-xs text-slate-400 hover:text-white">${esc(d.close)}</button>
            </div>
            <p class="text-xs text-slate-300 leading-relaxed">${esc(d.guestSaveDesc)}</p>
            <form id="modal-signup" class="space-y-2.5" novalidate>
              <input id="m-name" type="text" placeholder="${esc(d.namePlaceholder)}" class="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-cyan-500">
              <input id="m-email" type="email" placeholder="${esc(d.emailPlaceholder)}" class="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-cyan-500">
              <input id="m-password" type="password" placeholder="${esc(d.passwordPlaceholder)}" class="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-cyan-500">
              <p id="m-err" class="hidden text-xs text-rose-400"></p>
              <button type="submit" class="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold">${esc(d.createProfileBtn)}</button>
            </form>
            <button type="button" id="modal-copy" class="w-full py-2.5 rounded-xl bg-slate-800 text-slate-100 text-xs font-semibold">${esc(d.copySummaryBtn)}</button>
          `, (root) => {
            root.querySelector('#modal-close').addEventListener('click', closeModal);
            root.querySelector('#modal-copy').addEventListener('click', () => {
              copyText(buildReportText());
              closeModal();
              showToast(t().copiedToast);
            });
            root.querySelector('#modal-signup').addEventListener('submit', (e) => {
              e.preventDefault();
              const name = root.querySelector('#m-name').value.trim();
              const email = root.querySelector('#m-email').value.trim();
              const password = root.querySelector('#m-password').value;
              const err = root.querySelector('#m-err');
              if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 4) {
                err.textContent = t().authValidation;
                err.classList.remove('hidden');
                return;
              }
              const exists = state.accounts.some(acc =>
                String(acc.email || '').trim().toLowerCase() === email.toLowerCase() ||
                String(acc.name || '').trim().toLowerCase() === name.toLowerCase()
              );
              if (exists) {
                err.textContent = t().accountExists;
                err.classList.remove('hidden');
                return;
              }
              const newAccount = { mode: 'local', name, email, password, savedVehicle: null, history: [] };
              state.accounts = [...state.accounts, newAccount];
              state.profile = { ...newAccount };
              saveReportIntoProfile();
              closeModal();
              render();
              showToast(t().savedReportDone);
            });
          });
        });

        document.getElementById('btn-copy-summary').addEventListener('click', () => {
          copyText(buildReportText());
          showToast(t().copiedToast);
        });

        document.getElementById('btn-plan-new').addEventListener('click', startNewCheck);
      }

      function renderScreen6() {
        if (!state.diagnosis) state.diagnosis = computeDiagnosis(state);
        const d = t();
        const diag = state.diagnosis;
        const scen = d.scenarios[diag.scenarioId];
        const shops = WORKSHOPS[diag.scenarioId];

        return `
          <div class="space-y-4">
            ${renderBackBtn(d.backToPlan)}

            <div>
              <div class="text-xs text-cyan-300 font-semibold">${esc(scen.name)}</div>
              <h1 class="text-xl font-bold text-white mt-0.5">${esc(d.s6Title)}</h1>
              <p class="text-xs text-slate-400 mt-0.5">${esc(d.s6Sub)}</p>
            </div>

            <div class="space-y-2.5">
              ${shops.map(sh => {
                const rating = state.lang === 'el' ? sh.rating : sh.ratingEn;
                const booking = state.bookings[sh.id];
                return `
                  <div class="rounded-2xl bg-slate-900/85 border border-slate-800 p-3.5 space-y-2.5">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <div class="text-sm font-bold text-white">${esc(d.workshopNames[sh.id])}</div>
                        <div class="text-[11px] text-slate-300 mt-0.5">
                          <span class="text-amber-400">★</span> ${esc(rating)} (${sh.reviews}) · ${esc(d.workshopAvailability[sh.id])}
                        </div>
                      </div>
                      <span class="px-2 py-0.5 rounded-md bg-slate-800 text-[11px] font-semibold text-slate-200 shrink-0">${esc(fmtDist(sh.distKm))}</span>
                    </div>
                    <div class="text-[11px] text-slate-400">
                      ${esc(d.checkDurationLabel)}: ${sh.mins[0]}–${sh.mins[1]} ${esc(d.unitMin)}
                    </div>
                    ${booking ? `
                      <div class="rounded-lg bg-cyan-500/12 border border-cyan-500/40 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200">
                        ${esc(d.bookedBadge(d.days[booking.dayIdx], d.slots[booking.slotIdx]))}
                      </div>
                    ` : ''}
                    <div class="grid grid-cols-2 gap-1.5">
                      <button type="button" data-call="${sh.id}" class="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition-colors">${esc(d.btnCall)}</button>
                      <button type="button" data-dir="${sh.id}" class="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition-colors">${esc(d.btnDirections)}</button>
                      <button type="button" data-book="${sh.id}" class="py-2 rounded-lg bg-cyan-500/18 border border-cyan-500/45 hover:bg-cyan-500/28 text-xs font-bold text-cyan-200 transition-colors">${esc(d.btnBook)}</button>
                      <button type="button" data-send="${sh.id}" class="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors">${esc(d.btnSendReport)}</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <button type="button" id="btn-s6-new" class="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs font-semibold hover:bg-slate-800 transition-colors">
              ${esc(d.newCheckBtn)}
            </button>
          </div>
        `;
      }

      function bindScreen6() {
        document.getElementById('btn-back').addEventListener('click', () => {
          if (state.navStack[state.navStack.length - 1] === 'screen5') {
            goBack();
          } else {
            goTo('screen5', false);
          }
        });

        const shops = WORKSHOPS[state.diagnosis.scenarioId];
        const findShop = (id) => shops.find(s => s.id === id);

        document.querySelectorAll('[data-call]').forEach(btn => {
          btn.addEventListener('click', () => {
            const d = t();
            const sh = findShop(btn.getAttribute('data-call'));
            openModal(`
              <div class="text-sm font-bold text-white">${esc(d.callModalTitle)}</div>
              <p class="text-xs text-slate-300 leading-relaxed">${esc(d.callModalBody(d.workshopNames[sh.id], sh.phone))}</p>
              <button type="button" id="modal-close" class="w-full py-2.5 rounded-xl bg-slate-800 text-xs font-bold text-white">${esc(d.close)}</button>
            `, (root) => root.querySelector('#modal-close').addEventListener('click', closeModal));
          });
        });

        document.querySelectorAll('[data-dir]').forEach(btn => {
          btn.addEventListener('click', () => {
            const d = t();
            const sh = findShop(btn.getAttribute('data-dir'));
            const eta = Math.max(7, Math.round(sh.distKm * 3.1));
            openModal(`
              <div class="text-sm font-bold text-white">${esc(d.dirModalTitle)}</div>
              <p class="text-xs text-slate-300 leading-relaxed">${esc(d.dirModalBody(d.workshopNames[sh.id], String(sh.distKm).replace('.', state.lang === 'el' ? ',' : '.'), eta))}</p>
              <button type="button" id="modal-close" class="w-full py-2.5 rounded-xl bg-slate-800 text-xs font-bold text-white">${esc(d.close)}</button>
            `, (root) => root.querySelector('#modal-close').addEventListener('click', closeModal));
          });
        });

        document.querySelectorAll('[data-book]').forEach(btn => {
          btn.addEventListener('click', () => {
            const d = t();
            const id = btn.getAttribute('data-book');
            const sh = findShop(id);
            let dayIdx = state.bookings[id]?.dayIdx ?? 0;
            let slotIdx = state.bookings[id]?.slotIdx ?? 0;

            openModal(`
              <div class="flex items-center justify-between">
                <div class="text-sm font-bold text-white">${esc(d.bookModalTitle)}</div>
                <button type="button" id="modal-close" class="text-xs text-slate-400 hover:text-white">${esc(d.close)}</button>
              </div>
              <div class="text-xs text-cyan-300 font-semibold">${esc(d.workshopNames[sh.id])}</div>
              <div class="space-y-1.5">
                <div class="text-[11px] text-slate-400 font-semibold">${esc(d.bookDayLabel)}</div>
                <div class="grid grid-cols-3 gap-1.5">
                  ${d.days.map((day, idx) => `<button type="button" data-pick-day="${idx}" class="py-1.5 rounded-lg border text-xs font-semibold ${idx === dayIdx ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-950 border-slate-700 text-slate-300'}">${esc(day)}</button>`).join('')}
                </div>
              </div>
              <div class="space-y-1.5">
                <div class="text-[11px] text-slate-400 font-semibold">${esc(d.bookSlotLabel)}</div>
                <div class="grid grid-cols-4 gap-1.5">
                  ${d.slots.map((slot, idx) => `<button type="button" data-pick-slot="${idx}" class="py-1.5 rounded-lg border text-xs font-semibold ${idx === slotIdx ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-950 border-slate-700 text-slate-300'}">${esc(slot)}</button>`).join('')}
                </div>
              </div>
              <button type="button" id="modal-confirm-book" class="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold">${esc(d.bookConfirmBtn)}</button>
            `, (root) => {
              root.querySelector('#modal-close').addEventListener('click', closeModal);
              root.querySelectorAll('[data-pick-day]').forEach(b => {
                b.addEventListener('click', () => {
                  dayIdx = Number(b.getAttribute('data-pick-day'));
                  root.querySelectorAll('[data-pick-day]').forEach(x => {
                    const active = Number(x.getAttribute('data-pick-day')) === dayIdx;
                    x.className = `py-1.5 rounded-lg border text-xs font-semibold ${active ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-950 border-slate-700 text-slate-300'}`;
                  });
                });
              });
              root.querySelectorAll('[data-pick-slot]').forEach(b => {
                b.addEventListener('click', () => {
                  slotIdx = Number(b.getAttribute('data-pick-slot'));
                  root.querySelectorAll('[data-pick-slot]').forEach(x => {
                    const active = Number(x.getAttribute('data-pick-slot')) === slotIdx;
                    x.className = `py-1.5 rounded-lg border text-xs font-semibold ${active ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-950 border-slate-700 text-slate-300'}`;
                  });
                });
              });
              root.querySelector('#modal-confirm-book').addEventListener('click', () => {
                state.bookings[id] = { dayIdx, slotIdx };
                closeModal();
                render();
              });
            });
          });
        });

        document.querySelectorAll('[data-send]').forEach(btn => {
          btn.addEventListener('click', () => {
            const d = t();
            const sh = findShop(btn.getAttribute('data-send'));
            openModal(`
              <div class="flex items-center justify-between">
                <div class="text-sm font-bold text-white">${esc(d.sendModalTitle)}</div>
                <button type="button" id="modal-close" class="text-xs text-slate-400 hover:text-white">${esc(d.close)}</button>
              </div>
              <div class="text-xs text-cyan-300 font-semibold">${esc(d.workshopNames[sh.id])}</div>
              <pre class="whitespace-pre-wrap rounded-xl bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-200 font-sans leading-relaxed">${esc(buildReportText())}</pre>
              <button type="button" id="modal-send" class="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold">${esc(d.sendConfirmBtn)}</button>
            `, (root) => {
              root.querySelector('#modal-close').addEventListener('click', closeModal);
              root.querySelector('#modal-send').addEventListener('click', () => {
                closeModal();
                showToast(t().sentToast);
              });
            });
          });
        });

        document.getElementById('btn-s6-new').addEventListener('click', startNewCheck);
      }

      function render() {
        document.documentElement.lang = state.lang;
        renderTopBar();
        const root = document.getElementById('screen-root');

        if (state.screen === 'screen0') {
          root.innerHTML = renderScreen0();
          bindScreen0();
        } else if (state.screen === 'screen1') {
          root.innerHTML = renderScreen1();
          bindScreen1();
        } else if (state.screen === 'screen2') {
          root.innerHTML = renderScreen2();
          bindScreen2();
        } else if (state.screen === 'screen2b') {
          root.innerHTML = renderScreen2b();
          bindScreen2b();
        } else if (state.screen === 'screen3') {
          root.innerHTML = renderScreen3();
          bindScreen3();
        } else if (state.screen === 'screen4') {
          root.innerHTML = renderScreen4();
          bindScreen4();
        } else if (state.screen === 'screen5') {
          root.innerHTML = renderScreen5();
          bindScreen5();
        } else if (state.screen === 'screen6') {
          root.innerHTML = renderScreen6();
          bindScreen6();
        }
      }

      render();
})();