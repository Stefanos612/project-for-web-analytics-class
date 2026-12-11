'use strict';

const STORAGE_KEY = 'autosense_ai_state_v1';

const DEMO_VINS = {
  WVWZZZAUZJW000142: {
    vin: 'WVWZZZAUZJW000142',
    make: 'VW',
    model: 'Golf',
    engine: '1.4 TSI',
    trans: 'manual',
    year: '2018'
  },
  VNKKBAC3D0A000287: {
    vin: 'VNKKBAC3D0A000287',
    make: 'Toyota',
    model: 'Yaris',
    engine: '1.5 Hybrid',
    trans: 'automatic',
    year: '2021'
  },
  WF0NXXGCHNKU00319: {
    vin: 'WF0NXXGCHNKU00319',
    make: 'Ford',
    model: 'Focus',
    engine: '1.0 EcoBoost',
    trans: 'manual',
    year: '2020'
  }
};

const CATALOG = {
  VW: {
    Golf: { engines: ['1.0 TSI', '1.4 TSI', '1.5 eTSI', '2.0 TDI'], trans: ['manual', 'automatic'], years: [2016, 2024] },
    Polo: { engines: ['1.0 MPI', '1.0 TSI', '1.5 TSI'], trans: ['manual', 'automatic'], years: [2016, 2024] },
    Tiguan: { engines: ['1.5 TSI', '2.0 TDI', '1.4 eHybrid'], trans: ['manual', 'automatic'], years: [2017, 2024] }
  },
  Toyota: {
    Yaris: { engines: ['1.0 VVT-i', '1.5 VVT-i', '1.5 Hybrid'], trans: ['manual', 'automatic'], years: [2016, 2025] },
    Corolla: { engines: ['1.2 Turbo', '1.8 Hybrid', '2.0 Hybrid'], trans: ['manual', 'automatic'], years: [2018, 2025] },
    'C-HR': { engines: ['1.2 Turbo', '1.8 Hybrid', '2.0 Hybrid'], trans: ['manual', 'automatic'], years: [2017, 2025] }
  },
  Honda: {
    Civic: { engines: ['1.0 VTEC Turbo', '1.5 VTEC', '2.0 e:HEV'], trans: ['manual', 'automatic'], years: [2017, 2024] },
    Jazz: { engines: ['1.3 i-VTEC', '1.5 i-MMD Hybrid'], trans: ['manual', 'automatic'], years: [2016, 2024] },
    'HR-V': { engines: ['1.5 i-VTEC', '1.5 e:HEV'], trans: ['manual', 'automatic'], years: [2016, 2024] }
  },
  Ford: {
    Focus: { engines: ['1.0 EcoBoost', '1.5 EcoBoost', '1.5 EcoBlue'], trans: ['manual', 'automatic'], years: [2016, 2024] },
    Fiesta: { engines: ['1.1 Ti-VCT', '1.0 EcoBoost', '1.5 TDCi'], trans: ['manual', 'automatic'], years: [2016, 2023] },
    Puma: { engines: ['1.0 EcoBoost Hybrid', '1.5 EcoBlue'], trans: ['manual', 'automatic'], years: [2020, 2025] }
  },
  BMW: {
    '118': { engines: ['1.5 (136)', '1.5 (140)', '1.5 D (116)'], trans: ['manual', 'automatic'], years: [2017, 2024] },
    '320': { engines: ['2.0 (184)', '2.0 D (190)', '2.0 e (204)'], trans: ['manual', 'automatic'], years: [2017, 2024] },
    X1: { engines: ['1.5 (136)', '2.0 (192)', '2.0 D (150)'], trans: ['manual', 'automatic'], years: [2017, 2024] }
  },
  Audi: {
    A3: { engines: ['1.0 TFSI', '1.5 TFSI', '2.0 TDI'], trans: ['manual', 'automatic'], years: [2017, 2024] },
    A4: { engines: ['2.0 TFSI (150)', '2.0 TFSI (190)', '2.0 TDI (163)'], trans: ['manual', 'automatic'], years: [2016, 2024] },
    Q3: { engines: ['1.5 TFSI', '1.4 TFSI e', '2.0 TDI'], trans: ['manual', 'automatic'], years: [2018, 2024] }
  },
  Mercedes: {
    'A 180': { engines: ['1.3 (136)', '1.3 (163)', '2.0 D (116)'], trans: ['manual', 'automatic'], years: [2018, 2024] },
    'C 180': { engines: ['1.5 (156)', '1.5 (170)', '2.0 D (163)'], trans: ['manual', 'automatic'], years: [2017, 2024] },
    'GLA 200': { engines: ['1.3 (163)', '2.0 D (150)'], trans: ['automatic'], years: [2018, 2024] }
  },
  Nissan: {
    Qashqai: { engines: ['1.3 DIG-T', '1.5 e-POWER', '1.5 dCi'], trans: ['manual', 'automatic'], years: [2017, 2025] },
    Juke: { engines: ['1.0 DIG-T', '1.6 Hybrid'], trans: ['manual', 'automatic'], years: [2018, 2025] },
    Micra: { engines: ['1.0 IG-T', '0.9 IG-T'], trans: ['manual', 'automatic'], years: [2017, 2023] }
  }
};

const WHEN_IDS = ['idle', 'accel', 'braking', 'turning', 'bumps'];
const WHAT_IDS = ['squeal', 'grinding', 'vibration', 'shift_issue', 'power_loss', 'cel', 'fluid_leak', 'burning_smell', 'start_issue'];

const SCENARIO_COSTS = {
  brakes: { parts: [80, 170], labor: [60, 120], ignored: [420, 880] },
  engine: { parts: [60, 240], labor: [50, 140], ignored: [550, 1450] },
  leak: { parts: [45, 190], labor: [65, 180], ignored: [700, 2200] },
  transmission: { parts: [240, 620], labor: [180, 420], ignored: [1800, 4200] },
  suspension: { parts: [90, 280], labor: [70, 160], ignored: [550, 1400] },
  cooling: { parts: [55, 220], labor: [60, 170], ignored: [900, 2600] },
  battery: { parts: [85, 240], labor: [15, 60], ignored: [320, 680] },
  tires: { parts: [0, 220], labor: [20, 50], ignored: [280, 600] },
  exhaust: { parts: [90, 450], labor: [60, 180], ignored: [900, 2200] }
};

const SCENARIO_CAUSES = {
  brakes: [55, 30, 15],
  engine: [50, 32, 18],
  leak: [48, 34, 18],
  transmission: [52, 30, 18],
  suspension: [50, 32, 18],
  cooling: [48, 34, 18],
  battery: [58, 27, 15],
  tires: [52, 33, 15],
  exhaust: [50, 32, 18]
};

const WORKSHOPS = {
  brakes: [
    { id: 'brk1', rating: '4,9', ratingEn: '4.9', reviews: 142, distKm: 2.1, phone: '210 555 0142', mins: [30, 45] },
    { id: 'brk2', rating: '4,7', ratingEn: '4.7', reviews: 96, distKm: 3.8, phone: '210 555 0198', mins: [40, 60] },
    { id: 'brk3', rating: '4,6', ratingEn: '4.6', reviews: 74, distKm: 5.4, phone: '210 555 0175', mins: [30, 50] }
  ],
  engine: [
    { id: 'eng1', rating: '4,8', ratingEn: '4.8', reviews: 164, distKm: 1.9, phone: '210 555 0211', mins: [35, 55] },
    { id: 'eng2', rating: '4,7', ratingEn: '4.7', reviews: 112, distKm: 4.2, phone: '210 555 0244', mins: [45, 75] },
    { id: 'eng3', rating: '4,5', ratingEn: '4.5', reviews: 63, distKm: 6.0, phone: '210 555 0280', mins: [30, 50] }
  ],
  leak: [
    { id: 'lek1', rating: '4,9', ratingEn: '4.9', reviews: 118, distKm: 2.6, phone: '210 555 0310', mins: [30, 50] },
    { id: 'lek2', rating: '4,7', ratingEn: '4.7', reviews: 89, distKm: 4.5, phone: '210 555 0349', mins: [45, 70] },
    { id: 'lek3', rating: '4,6', ratingEn: '4.6', reviews: 71, distKm: 5.9, phone: '210 555 0392', mins: [40, 60] }
  ],
  transmission: [
    { id: 'trn1', rating: '4,8', ratingEn: '4.8', reviews: 128, distKm: 2.4, phone: '210 555 0415', mins: [45, 75] },
    { id: 'trn2', rating: '4,6', ratingEn: '4.6', reviews: 85, distKm: 5.1, phone: '210 555 0468', mins: [60, 90] },
    { id: 'trn3', rating: '4,5', ratingEn: '4.5', reviews: 59, distKm: 6.7, phone: '210 555 0491', mins: [45, 65] }
  ],
  suspension: [
    { id: 'sus1', rating: '4,9', ratingEn: '4.9', reviews: 134, distKm: 2.3, phone: '210 555 0512', mins: [30, 50] },
    { id: 'sus2', rating: '4,7', ratingEn: '4.7', reviews: 91, distKm: 4.1, phone: '210 555 0548', mins: [45, 65] },
    { id: 'sus3', rating: '4,6', ratingEn: '4.6', reviews: 67, distKm: 5.8, phone: '210 555 0590', mins: [35, 55] }
  ],
  cooling: [
    { id: 'col1', rating: '4,9', ratingEn: '4.9', reviews: 151, distKm: 1.8, phone: '210 555 0614', mins: [30, 45] },
    { id: 'col2', rating: '4,7', ratingEn: '4.7', reviews: 104, distKm: 3.9, phone: '210 555 0647', mins: [40, 60] },
    { id: 'col3', rating: '4,5', ratingEn: '4.5', reviews: 62, distKm: 6.2, phone: '210 555 0688', mins: [35, 55] }
  ],
  battery: [
    { id: 'bat1', rating: '4,9', ratingEn: '4.9', reviews: 178, distKm: 1.5, phone: '210 555 0711', mins: [20, 35] },
    { id: 'bat2', rating: '4,8', ratingEn: '4.8', reviews: 119, distKm: 3.4, phone: '210 555 0745', mins: [25, 45] },
    { id: 'bat3', rating: '4,6', ratingEn: '4.6', reviews: 81, distKm: 5.2, phone: '210 555 0789', mins: [30, 50] }
  ],
  tires: [
    { id: 'tir1', rating: '4,9', ratingEn: '4.9', reviews: 192, distKm: 1.7, phone: '210 555 0813', mins: [25, 40] },
    { id: 'tir2', rating: '4,7', ratingEn: '4.7', reviews: 138, distKm: 3.6, phone: '210 555 0849', mins: [30, 50] },
    { id: 'tir3', rating: '4,6', ratingEn: '4.6', reviews: 94, distKm: 5.5, phone: '210 555 0882', mins: [30, 45] }
  ],
  exhaust: [
    { id: 'exh1', rating: '4,8', ratingEn: '4.8', reviews: 121, distKm: 2.5, phone: '210 555 0916', mins: [35, 55] },
    { id: 'exh2', rating: '4,7', ratingEn: '4.7', reviews: 88, distKm: 4.4, phone: '210 555 0951', mins: [45, 70] },
    { id: 'exh3', rating: '4,5', ratingEn: '4.5', reviews: 64, distKm: 6.3, phone: '210 555 0987', mins: [40, 60] }
  ]
};

const AUDIO_SAMPLE_IDS = [
  'brake_squeal',
  'engine_rough',
  'gear_clunk',
  'suspension_thud',
  'cooling_fan',
  'battery_crank',
  'tire_hum',
  'exhaust_rattle'
];

const PHOTO_SAMPLE_IDS = [
  'fluid_photo',
  'cel_photo',
  'temp_high_photo',
  'battery_lamp_photo',
  'tire_wear_photo',
  'exhaust_smoke_photo'
];

const I18N = {
  el: {
    brand: 'AutoSense AI',
    back: 'Πίσω',
    close: 'Κλείσιμο',
    unknown: 'Δεν γνωρίζω',
    unitKm: 'χλμ.',
    unitMin: 'λεπτά',
    guestBadge: 'Επισκέπτης',
    signOut: 'Αποσύνδεση',
    homeLead: 'Πριν πας συνεργείο, δες αν είναι ασφαλές να οδηγήσεις, τι πιθανώς φταίει και ένα ενδεικτικό εύρος κόστους.',
    continueGuest: 'Συνέχεια ως επισκέπτης',
    continueUser: 'Συνέχεια',
    signIn: 'Σύνδεση',
    signUp: 'Εγγραφή',
    signInTitle: 'Σύνδεση στο προφίλ',
    signInDesc: 'Συνδέσου με όνομα ή email και τον κωδικό σου.',
    identifierLabel: 'Όνομα ή Email',
    identifierPlaceholder: 'π.χ. Ελένη Παπαδοπούλου ή eleni@example.gr',
    passwordLabel: 'Κωδικός πρόσβασης',
    passwordPlaceholder: 'Τουλάχιστον 4 χαρακτήρες',
    signInSubmitBtn: 'Σύνδεση',
    signInValidationEmpty: 'Συμπλήρωσε όνομα ή email και κωδικό πρόσβασης.',
    signInInvalid: 'Δεν βρέθηκε προφίλ με αυτά τα στοιχεία ή ο κωδικός είναι λάθος.',
    demoBoxDesc: 'Ή φόρτωσε γρήγορα το προφίλ επίδειξης (VW Golf 1.4 TSI, 2018).',
    loadDemoBtn: 'Φόρτωση προφίλ επίδειξης',
    signUpTitle: 'Νέο τοπικό προφίλ',
    signUpDesc: 'Αποθηκεύεται τοπικά σε αυτή τη συσκευή.',
    nameLabel: 'Όνομα',
    namePlaceholder: 'π.χ. Ελένη Παπαδοπούλου',
    emailLabel: 'Ηλεκτρονικό ταχυδρομείο',
    emailPlaceholder: 'π.χ. eleni@example.gr',
    createProfileBtn: 'Δημιουργία προφίλ',
    authValidation: 'Συμπλήρωσε όνομα, έγκυρη διεύθυνση email και κωδικό (τουλάχιστον 4 χαρακτήρες).',
    accountExists: 'Υπάρχει ήδη προφίλ με αυτό το όνομα ή email.',
    prototypeNote: 'Αυτό είναι διαδραστικό πρωτότυπο: η ανάλυση ήχου/εικόνας, τα συνεργεία, οι κλήσεις, οι διαδρομές και τα ραντεβού είναι προσομοιωμένα ή μη διαθέσιμα. Οι εκτιμήσεις δεν αντικαθιστούν μηχανικό.',

    s1Title: 'Προφίλ οχήματος',
    s1Sub: 'Δώσε τα βασικά στοιχεία για πιο στοχευμένο έλεγχο.',
    quickFillBtn: 'Γρήγορη συμπλήρωση αποθηκευμένου',
    quickFillNote: 'Συμπληρώνει το αποθηκευμένο όχημα (όχι χιλιόμετρα). Μπορείς να αλλάξεις όποιο πεδίο θες.',
    historyToggle: 'Ιστορικό ελέγχων',
    historyEmpty: 'Δεν υπάρχουν αποθηκευμένοι έλεγχοι ακόμη.',
    vinLabel: 'Αριθμός πλαισίου (VIN)',
    vinOptional: 'προαιρετικό',
    vinPlaceholder: '17 χαρακτήρες',
    vinHelpTitle: 'Τι είναι ο αριθμός πλαισίου;',
    vinHelpBody: 'Είναι μοναδικός κωδικός 17 χαρακτήρων για το αμάξι σου. Θα τον βρεις στη κάτω γωνία του παρμπρίζ, στην κολόνα της πόρτας του οδηγού ή στην άδεια κυκλοφορίας. Δεν είναι υποχρεωτικός.',
    vinClearedNotice: 'Ο αριθμός πλαισίου καθαρίστηκε επειδή άλλαξαν τα στοιχεία.',
    demoVinsLabel: 'Δοκιμαστικά δείγματα (φανταστικά)',
    makeLabel: 'Μάρκα',
    modelLabel: 'Μοντέλο',
    selectPlaceholder: 'Επιλογή...',
    engineLabel: 'Κινητήρας',
    transLabel: 'Κιβώτιο',
    yearLabel: 'Έτος',
    yearUpLabel: 'Αύξηση έτους',
    yearDownLabel: 'Μείωση έτους',
    mileageLabel: 'Χιλιόμετρα',
    mileagePlaceholder: 'π.χ. 68500',
    mileageHint: 'Προαιρετικό. Χωρίς χιλιόμετρα, η εκτίμηση φθοράς μένει πιο γενική.',
    saveVehicleLabel: 'Αποθήκευση οχήματος στο προφίλ',
    engineHelpTitle: 'Τι δείχνει ο κινητήρας;',
    engineHelpBody: 'Ο κυβισμός (π.χ. 1.4) και ο τύπος καυσίμου ή υβριδικού δείχνουν ποια εξαρτήματα φοράει το αμάξι. Στην άδεια κυκλοφορίας φαίνονται στα πεδία P.1 και P.3.',
    transHelpTitle: 'Τι είναι το κιβώτιο ταχυτήτων;',
    transHelpBody: 'Χειροκίνητο σημαίνει ότι αλλάζεις ταχύτητες με λεβιέ και συμπλέκτη. Αυτόματο σημαίνει ότι τις αλλάζει μόνο του. Αν δεν είσαι σίγουρος, διάλεξε «Δεν γνωρίζω». Συνήθως αναφέρεται στα έγγραφα αγοράς ή στο εγχειρίδιο.',
    transNames: {
      manual: 'Χειροκίνητο',
      automatic: 'Αυτόματο',
      unknown: 'Δεν γνωρίζω'
    },
    s1Continue: 'Συνέχεια στην κάτοψη',

    s2Title: 'Πού το εντοπίζεις;',
    s2Sub: 'Διάλεξε όσα σημεία θέλεις. Πάτα ξανά για αποεπιλογή.',
    zoneCounter: (n) => `${n} επιλεγμένα`,
    tooManyZonesWarning: 'Πιθανά - μειωμένη ακρίβεια προβλέψεων',
    zonesShort: {
      'wheel-fl': 'Εμπρός Α',
      'wheel-fr': 'Εμπρός Δ',
      'wheel-rl': 'Πίσω Α',
      'wheel-rr': 'Πίσω Δ',
      engine: 'Κινητήρας / Εμπρός',
      underbody: 'Κάτω μέρος',
      rear: 'Πίσω μέρος'
    },
    zonesFull: {
      'wheel-fl': 'Τροχός εμπρός αριστερά',
      'wheel-fr': 'Τροχός εμπρός δεξιά',
      'wheel-rl': 'Τροχός πίσω αριστερά',
      'wheel-rr': 'Τροχός πίσω δεξιά',
      engine: 'Κινητήρας / εμπρός',
      underbody: 'Κάτω μέρος',
      rear: 'Πίσω μέρος'
    },
    noIdeaZone: 'Δεν έχω ιδέα από πού έρχεται',
    s2Continue: 'Συνέχεια στις ερωτήσεις',

    s2bTitle: 'Τι παρατηρείς;',
    s2bSub: 'Μπορείς να διαλέξεις όσα ταιριάζουν.',
    q1Title: 'Πότε εμφανίζεται;',
    q2Title: 'Τι νιώθεις, ακούς ή βλέπεις;',
    whenLabels: {
      idle: 'Ρελαντί / παρκαρισμένο',
      accel: 'Επιτάχυνση',
      braking: 'Φρενάρισμα',
      turning: 'Στροφές',
      bumps: 'Λακκούβες'
    },
    whatLabels: {
      squeal: 'Τσίριγμα',
      grinding: 'Μεταλλικό τρίψιμο / χτύπημα',
      vibration: 'Τρέμουλο',
      shift_issue: 'Δυσκολία αλλαγής ταχυτήτων',
      power_loss: 'Απώλεια δύναμης',
      cel: 'Λυχνία κινητήρα',
      fluid_leak: 'Υγρά κάτω από το αμάξι',
      burning_smell: 'Μυρωδιά καμένου',
      start_issue: 'Δυσκολία εκκίνησης / τρεμόπαιγμα φώτων'
    },
    summaryCardTitle: 'Τι δείχνουν οι επιλογές μέχρι εδώ',
    summaryChangeZones: 'Αλλαγή ζωνών',
    summaryNoneYet: 'Διάλεξε τουλάχιστον μία ένδειξη παραπάνω για να δεις κατεύθυνση.',
    summaryLine: (scenarioName, zoneText) => `Με βάση ${zoneText}, τα στοιχεία συγκλίνουν περισσότερο σε: ${scenarioName}.`,
    summaryUnknownLoc: 'χωρίς εντοπισμένο σημείο',
    s2bContinue: 'Επιβεβαίωση & συνέχεια',

    s3Title: 'Τεκμήρια & περιγραφή',
    s3Sub: 'Όλα είναι προαιρετικά. Πρόσθεσε ό,τι σε βολεύει.',
    evBtnImage: 'Εικόνα',
    evBtnAudio: 'Ήχος',
    evBtnFile: 'Αρχείο',
    evBtnText: 'Περιγραφή με λόγια',
    evBackToOptions: 'Επιστροφή στις 4 επιλογές',
    useTestCaseBtn: 'Use test case',
    useTestCaseFileBtn: 'Use test case',
    audioTestCaseLaterToast: 'Το test case ήχου θα προστεθεί αργότερα.',
    testCaseFreeText: 'Τσιρίζει ο μπροστινός αριστερά τροχός όταν φρενάρω',
    audioIdle: 'Σε αναμονή. Δεν γίνεται καμία ηχογράφηση πριν πατήσεις έναρξη.',
    audioStart: 'Άνοιγμα μικροφώνου',
    audioStop: 'Διακοπή',
    audioLiveLabel: 'Ζωντανή ηχογράφηση μικροφώνου',
    audioSimLabel: 'Προσομοιωμένη λήψη δείγματος',
    audioFallbackNote: 'Δεν δόθηκε πρόσβαση σε μικρόφωνο — έγινε μετάβαση σε προσομοιωμένο δείγμα.',
    audioReadyLabel: 'Καταχωρημένος ήχος',
    audioClear: 'Αφαίρεση',
    audioSimPresetLabel: 'Ή επίλεξε προσομοιωμένο δείγμα ήχου',
    audioUseSimBtn: 'Χρήση δείγματος ήχου',
    audioSamples: {
      brake_squeal: 'Ψιλό τσίριγμα στο φρενάρισμα',
      engine_rough: 'Ασταθές ρελαντί / ρετάρισμα κινητήρα',
      gear_clunk: 'Χτύπημα στην αλλαγή ταχύτητας',
      suspension_thud: 'Γδούπος ανάρτησης σε λακκούβα',
      cooling_fan: 'Δυνατό βεντιλατέρ / βράσιμο ψυκτικού',
      battery_crank: 'Αργό γύρισμα μίζας στην εκκίνηση',
      tire_hum: 'Βουητό / τρέμουλο τροχού στην ταχύτητα',
      exhaust_rattle: 'Κροτάλισμα / φύσημα εξάτμισης από πίσω'
    },
    photoIdle: 'Η κάμερα ανοίγει μόνο όταν το ζητήσεις ή επίλεξε δείγμα/test case.',
    photoOpenCam: 'Άνοιγμα κάμερας',
    photoCapture: 'Λήψη φωτογραφίας',
    photoFreezeSample: 'Πάγωμα δείγματος',
    photoRetake: 'Επανάληψη',
    photoFallbackNote: 'Η κάμερα δεν είναι διαθέσιμη — άνοιξε προσομοιωμένο σκόπευτρο.',
    photoSimPresetLabel: 'Προσομοιωμένα δείγματα εικόνας',
    photoUseSimBtn: 'Χρήση δείγματος εικόνας',
    photoSamples: {
      fluid_photo: 'Διαρροή λαδιού κάτω από το όχημα (Test case)',
      cel_photo: 'Αναμμένη λυχνία κινητήρα (Check Engine)',
      temp_high_photo: 'Ένδειξη υψηλής θερμοκρασίας / ατμός',
      battery_lamp_photo: 'Κόκκινη ένδειξη μπαταρίας στο ταμπλό',
      tire_wear_photo: 'Φθαρμένο πέλμα / φούσκα στο ελαστικό',
      exhaust_smoke_photo: 'Έντονος καπνός εξάτμισης / ένδειξη DPF'
    },
    filePickLabel: 'Επιλογή αρχείου',
    fileSampleName: 'oil_leak.jpg',
    fileSimulatedTag: 'Test case · Διαρροή λαδιού',
    fileRealTag: 'Αρχείο χρήστη',
    freeTextLabel: 'Περίγραψέ το με δικά σου λόγια',
    freeTextPlaceholder: 'π.χ. τσιρίζει ο μπροστά αριστερός τροχός όταν πατάω φρένο',
    runDiagBtn: 'Εκτίμηση',
    analyzingTitle: 'Έλεγχος στοιχείων',
    analyzingSub: (veh) => `Συνδυασμός ζωνών, συμπτωμάτων και τεκμηρίων για: ${veh}`,

    traffic: {
      green: { title: 'Πράσινο · Συνέχισε κανονικά', desc: 'Μπορείς να κινηθείς κανονικά και να κλείσεις έναν προγραμματισμένο έλεγχο.' },
      amber: { title: 'Πορτοκαλί · Ήπια οδήγηση έως συνεργείο', desc: 'Οδήγησε ήρεμα, χωρίς απότομες κινήσεις, και πήγαινε σύντομα για έλεγχο.' },
      red: { title: 'Κόκκινο · Σταμάτα με ασφάλεια', desc: 'Ακινητοποίησε το όχημα σε ασφαλές σημείο και μην το οδηγήσεις.' }
    },
    whyTitle: 'Γιατί βγήκε αυτό',
    whyZones: 'Ζώνες',
    whySymptoms: 'Επιλογές',
    whyEvidence: 'Τεκμήρια & κείμενο',
    whyMileage: 'Χιλιόμετρα',
    whyNoMileage: 'Δεν δόθηκαν — η εκτίμηση φθοράς μένει πιο γενική.',
    whyNoEvidence: 'Δεν προστέθηκαν τεκμήρια ή κείμενο.',
    whyPriorityNote: 'Υπήρχαν κοντινές ενδείξεις· προκρίθηκε το πιο κρίσιμο για ασφάλεια.',
    causesTitle: 'Πιθανές αιτίες (ενδεικτική κατανομή)',
    costNowTitle: 'Ενδεικτικό κόστος τώρα',
    costParts: 'Ανταλλακτικά',
    costLabor: 'Εργασία',
    costIgnoredTitle: 'Αν αγνοηθεί',
    techToggleClosed: 'Τεχνική εξήγηση (τι κάνει & γιατί χαλάει)',
    techToggleOpen: 'Απόκρυψη τεχνικής εξήγησης',
    techWhatLabel: 'Τι κάνει',
    techWhyLabel: 'Γιατί χαλάει',
    diagDisclaimer: 'Πρόκειται για ενδεικτική εκτίμηση πρωτοτύπου και όχι για διάγνωση μηχανικού.',
    toPlanBtn: 'Πλάνο δράσης',
    newCheckBtn: 'Νέος έλεγχος',

    s5Title: 'Πλάνο δράσης',
    s5Sub: 'Βήματα αντιμετώπισης προσαρμοσμένα στην κατάσταση οδήγησης.',
    seeWorkshopsBtn: 'Δες συνεργεία',
    s6Title: 'Προτεινόμενα συνεργεία',
    s6Sub: 'Προσομοιωμένες επιλογές με διαθεσιμότητα, διάρκεια ελέγχου και ενέργειες.',
    backToPlan: 'Πίσω στο πλάνο δράσης',
    reviewsWord: 'αξιολογήσεις',
    checkDurationLabel: 'Έλεγχος',
    btnCall: 'Κλήση',
    btnDirections: 'Οδηγίες',
    btnBook: 'Ραντεβού',
    btnSendReport: 'Αποστολή αναφοράς',
    saveReportBtn: 'Αποθήκευση αναφοράς',
    savedReportDone: 'Η αναφορά αποθηκεύτηκε στο τοπικό ιστορικό.',
    guestSaveTitle: 'Αποθήκευση αναφοράς',
    guestSaveDesc: 'Ως επισκέπτης δεν έχεις τοπικό ιστορικό. Φτιάξε προφίλ επί τόπου ή αντίγραψε τη σύνοψη.',
    copySummaryBtn: 'Αντιγραφή σύνοψης',
    copiedToast: 'Η σύνοψη αντιγράφηκε.',
    callModalTitle: 'Προσομοιωμένη κλήση',
    callModalBody: (name, phone) => `Προσομοίωση κλήσης προς «${name}» (${phone}). Δεν γίνεται πραγματική κλήση.`,
    dirModalTitle: 'Προσομοιωμένη διαδρομή',
    dirModalBody: (name, dist, mins) => `Προς «${name}»: ${dist} χλμ., περίπου ${mins} λεπτά με ήπια κίνηση. Ενδεικτική διαδρομή πρωτοτύπου.`,
    bookModalTitle: 'Προσομοιωμένο ραντεβού',
    bookDayLabel: 'Ημέρα',
    bookSlotLabel: 'Ώρα',
    bookConfirmBtn: 'Επιβεβαίωση ραντεβού',
    bookedBadge: (day, slot) => `Κλεισμένο (προσομοίωση): ${day}, ${slot}`,
    sendModalTitle: 'Προεπισκόπηση για τον μηχανικό',
    sendConfirmBtn: 'Προσομοίωση αποστολής',
    sentToast: 'Προσομοίωση: η αναφορά στάλθηκε στο συνεργείο.',
    days: ['Αύριο', 'Μεθαύριο', 'Παρασκευή'],
    slots: ['09:00', '11:30', '15:00', '17:00'],

    scenarios: {
      brakes: {
        name: 'Φρένα',
        causes: [
          'Φθαρμένα τακάκια ή δείκτης φθοράς',
          'Επιφανειακή φθορά ή ανομοιομορφία δισκόπλακας',
          'Κολλημένος οδηγός δαγκάνας ή σκόνη/βρωμιά'
        ],
        whatItDoes: 'Μετατρέπει την πίεση του ποδιού σε τριβή πάνω στους δίσκους ώστε να κόβει ταχύτητα ο τροχός ελεγχόμενα.',
        whyItFails: 'Τα τακάκια λεπταίνουν με τα χιλιόμετρα, οι δίσκοι κάνουν νύχι ή ζεσταίνονται, και η υγρασία/βρωμιά κολλάει τα κινούμενα μέρη.',
        steps: {
          green: [
            'Συνέχισε κανονικά, αλλά πρόσεξε αν αλλάξει ο ήχος ή το πεντάλ.',
            'Κλείσε έλεγχο πάχους τακακιών και δίσκων μέσα στις επόμενες ημέρες.',
            'Απόφυγε πλύσιμο καυτών φρένων με κρύο νερό.'
          ],
          amber: [
            'Κράτα μεγαλύτερη απόσταση ασφαλείας και φρενάρισε προοδευτικά.',
            'Απόφυγε παρατεταμένες κατηφόρες με συνεχές φρένο.',
            'Κάνε οπτικό έλεγχο στον τροχό για σκούρα ίχνη ή υγρασία πριν ξεκινήσεις.',
            'Ζήτησε μέτρηση τακακιών, δίσκων και δαγκάνας στο συνεργείο.'
          ],
          red: [
            'Άναψε αλάρμ και σταμάτα σε ασφαλές σημείο χωρίς απότομο φρενάρισμα.',
            'Μην συνεχίσεις αν το πεντάλ βυθίζεται, μυρίζει έντονα καμένο ή υπάρχει υγρό.',
            'Άφησε το όχημα ακινητοποιημένο και μην το οδηγήσεις μέχρι να ελεγχθεί.'
          ]
        }
      },
      engine: {
        name: 'Ανάφλεξη, Τροφοδοσία & Απόδοση Κινητήρα',
        causes: [
          'Μπουζί ή πολλαπλασιαστής ανάφλεξης',
          'Αισθητήρας ροής/πίεσης αέρα (MAF/MAP) ή αισθητήρας λ',
          'Μπεκ καυσίμου ή μικρή διαρροή υποπίεσης'
        ],
        whatItDoes: 'Ο εγκέφαλος συγχρονίζει καύσιμο, αέρα και σπινθήρα ώστε ο κινητήρας να αποδίδει ομαλά και οικονομικά.',
        whyItFails: 'Τα μπουζί και οι πολλαπλασιαστές φθείρονται από θερμοκρασία, οι αισθητήρες χάνουν ακρίβεια ή περνά αμέτρητος αέρας.',
        steps: {
          green: [
            'Έλεγξε αν έκλεισε καλά η τάπα καυσίμου (όταν σβήσει ο κινητήρας).',
            'Συνέχισε κανονικά, παρακολουώντας αν η ένδειξη αρχίσει να αναβοσβήνει.',
            'Κλείσε ανάγνωση κωδικών βλάβης για να μη μείνει η αιτία στο σκοτάδι.'
          ],
          amber: [
            'Οδήγησε με χαμηλές στροφές και χωρίς απότομο γκάζι.',
            'Μην πιέζεις σε ανηφόρες ή προσπεράσεις αν νιώθεις ρετάρισμα ή τρέμουλο.',
            'Πήγαινε σύντομα για διάγνωση ανάφλεξης, τροφοδοσίας και αισθητήρων.'
          ],
          red: [
            'Σταμάτα άμεσα και σβήσε τον κινητήρα για να προστατέψεις τον καταλύτη.',
            'Μην ξαναξεκινήσεις αν υπάρχει καπνός, μυρωδιά καμένου ή έντονο τρέμουλο.',
            'Κράτησε το όχημα ακινητοποιημένο και μην το οδηγήσεις μέχρι να ελεγχθεί.'
          ]
        }
      },
      leak: {
        name: 'Διαρροή υγρών',
        causes: [
          'Σύνδεσμος ή κολάρο ψυκτικού κυκλώματος',
          'Φλάντζα λαδιού κινητήρα ή τάπα κάρτερ',
          'Κύκλωμα φρένων ή υγρό κιβωτίου'
        ],
        whatItDoes: 'Τα υγρά ψύχουν, λιπαίνουν και μεταφέρουν πίεση σε κινητήρα, φρένα και κιβώτιο.',
        whyItFails: 'Τα λάστιχα και οι φλάντζες σκληραίνουν από θερμοκρασία και χρόνο, ή χαλαρώνουν μετά από εργασίες.',
        steps: {
          red: [
            'Σταμάτα σε ασφαλές σημείο και μην κινήσεις ξανά το όχημα.',
            'Μην αγγίζεις καυτά υγρά και μην ανοίγεις ζεστό κύκλωμα ψύξης.',
            'Βγάλε μια φωτογραφία της κηλίδας από απόσταση για τον μηχανικό.',
            'Κράτησε το όχημα ακινητοποιημένο· η οδήγηση χωρίς λάδι, ψυκτικό ή υγρό φρένων είναι επικίνδυνη.'
          ]
        }
      },
      transmission: {
        name: 'Κιβώτιο ταχυτήτων',
        causes: [
          'Φθορά συμπλέκτη ή υδραυλικού κυκλώματος (χειροκίνητο)',
          'Χαμηλή στάθμη ή γήρανση υγρού κιβωτίου / ρύθμιση αλλαγών',
          'Ντίζες επιλογέα ή εσωτερική φθορά συγχρονιστών'
        ],
        whatItDoes: 'Μεταφέρει τη δύναμη του κινητήρα στους τροχούς στην κατάλληλη σχέση για εκκίνηση και ταχύτητα.',
        whyItFails: 'Η κίνηση στην πόλη φθείρει συμπλέκτη, το υγρό χάνει ιδιότητες και οι σύνδεσμοι χάνουν ακρίβεια.',
        steps: {
          green: [
            'Σημείωσε σε ποιες σχέσεις (π.χ. 1η–2η) φαίνεται η δυσκολία.',
            'Κλείσε έλεγχο επιλογέα και στάθμης υγρού.'
          ],
          amber: [
            'Μην πιέζεις τον λεβιέ αν «σκαλώνει»· πάτα πλήρως συμπλέκτη όπου υπάρχει.',
            'Απόφυγε απότομες εκκινήσεις και ρυμούλκηση.',
            'Ζήτησε έλεγχο συμπλέκτη, επιλογέα και υγρού κιβωτίου.'
          ],
          red: [
            'Σταμάτα σε ασφαλές σημείο αν μυρίζει καμένο ή χάνεται η κίνηση.',
            'Μην επιμένεις με γκάζι ενώ δεν εμπλέκεται σωστά σχέση.',
            'Άφησε το όχημα ακινητοποιημένο και μην το οδηγήσεις για να αποφευχθεί μεγάλη ζημιά.'
          ]
        }
      },
      suspension: {
        name: 'Ανάρτηση & Σύστημα Διεύθυνσης',
        causes: [
          'Φθαρμένα σινεμπλόκ, μπαλάκια ή ακρόμπαρα',
          'Φθαρμένα αμορτισέρ ή βάσεις αμορτισέρ (top mounts)',
          'Ζαμφόρ ή σύνδεσμοι αντιστρεπτικής ράβδου'
        ],
        whatItDoes: 'Απορροφά τις ανωμαλίες του δρόμου, κρατά τους τροχούς σε επαφή με την άσφαλτο και μεταφέρει με ακρίβεια τις εντολές του τιμονιού.',
        whyItFails: 'Οι λακκούβες, τα σαμαράκια και τα χιλιόμετρα καταπονούν τα ελαστικά σινεμπλόκ, τις αρθρώσεις και τις τσιμούχες των αμορτισέρ.',
        steps: {
          green: [
            'Σημείωσε σε ποιες ταχύτητες ή ανωμαλίες ακούγεται ο θόρυβος.',
            'Προγραμμάτισε έναν έλεγχο τζόγων σε αναβατόριο.'
          ],
          amber: [
            'Μείωσε ταχύτητα πριν από λακκούβες, ράγες και σαμαράκια.',
            'Κράτα σταθερά το τιμόνι με δύο χέρια και απόφυγε απότομους ελιγμούς.',
            'Κλείσε έλεγχο αναρτήσεων, ψαλιδιών και συστήματος διεύθυνσης.'
          ],
          red: [
            'Ελάττωσε αμέσως ταχύτητα και σταμάτα σε ασφαλές σημείο.',
            'Μην συνεχίσεις αν το τιμόνι έχει έντονο τρέμουλο, τραβάει απότομα ή υπάρχει διαρροή λαδιού στο αμορτισέρ.',
            'Άφησε το όχημα ακινητοποιημένο και μην το οδηγήσεις μέχρι να ελεγχθεί.'
          ]
        }
      },
      cooling: {
        name: 'Σύστημα Ψύξης & Υπερθέρμανση',
        causes: [
          'Κολλημένος θερμοστάτης ή βλάβη βεντιλατέρ ψυγείου',
          'Απώλεια πίεσης, καπάκι δοχείου διαστολής ή τρύπιο κολάρο',
          'Φθαρμένη αντλία νερού'
        ],
        whatItDoes: 'Κυκλοφορεί το ψυκτικό υγρό γύρω από τον κινητήρα και το ψυγείο ώστε η θερμοκρασία λειτουργίας να μένει σταθερή.',
        whyItFails: 'Ο θερμοστάτης μπλοκάρει, τα κολάρα ξεραίνονται από τη θερμότητα ή η φτερωτή της αντλίας χάνει απόδοση.',
        steps: {
          green: [
            'Παρακολούθησε τον δείκτη θερμοκρασίας στην κίνηση και έλεγξε τη στάθμη παραφλού μόνο όταν κρυώσει τελείως ο κινητήρας.',
            'Προγραμμάτισε έλεγχο πίεσης κυκλώματος και λειτουργίας βεντιλατέρ.'
          ],
          amber: [
            'Άνοιξε το καλοριφέρ στο τέρμα ζεστό για να αποφορτίσεις προσωρινά τη θερμοκρασία του κινητήρα.',
            'Οδήγησε ήπια με χαμηλές στροφές, αποφεύγοντας μποτιλιάρισμα και ανηφόρες.',
            'Μην ανοίξεις ποτέ το καπάκι του δοχείου όσο ο κινητήρας είναι ζεστός.'
          ],
          red: [
            'Σταμάτα αμέσως στην άκρη, σβήσε τον κινητήρα και άνοιξε τα αλάρμ.',
            'Μείνε μακριά από ατμούς και μην ανοίξεις το καπάκι ψυγείου/δοχείου (κίνδυνος εγκαύματος).',
            'Μην ξαναβάλεις μπροστά· η υπερθέρμανση μπορεί να κάψει φλάντζα κεφαλής.'
          ]
        }
      },
      battery: {
        name: 'Μπαταρία & Σύστημα Φόρτισης',
        causes: [
          'Εξασθενημένη μπαταρία 12V',
          'Ανεπαρκής φόρτιση δυναμό ή ρυθμιστής τάσης',
          'Οξειδωμένοι πόλοι ή παρασιτική κατανάλωση ρεύματος'
        ],
        whatItDoes: 'Παρέχει την ενέργεια εκκίνησης στη μίζα και τροφοδοτεί σταθερά όλα τα ηλεκτρονικά και φωτιστικά συστήματα.',
        whyItFails: 'Οι ακραίες θερμοκρασίες και οι σύντομες διαδρομές ρίχνουν τη χωρητικότητα της μπαταρίας, ενώ το δυναμό φθείρεται με τη χρήση.',
        steps: {
          green: [
            'Περιόρισε τις πολύ σύντομες διαδρομές και σβήνε φώτα/καταναλωτές πριν σβήσεις τον κινητήρα.',
            'Κάνε μια δωρεάν μέτρηση τάσης μπαταρίας και φόρτισης δυναμό.'
          ],
          amber: [
            'Απόφυγε να σβήσεις τον κινητήρα σε σημείο όπου θα δυσκολευτείς να ξαναπάρεις μπροστά.',
            'Κλείσε περιττούς καταναλωτές (κλιματισμό, θερμαινόμενα καθίσματα, ηχοσύστημα) μέχρι να φτάσεις σε ηλεκτρολόγο.',
            'Έλεγξε αν οι πόλοι της μπαταρίας είναι σφιχτοί και καθαροί.'
          ],
          red: [
            'Αν άναψε κόκκινο λαμπάκι μπαταρίας εν κινήσει ή σβήνει το όχημα, σταμάτα με ασφάλεια το συντομότερο.',
            'Σβήσε όλους τους ηλεκτρικούς καταναλωτές, γιατί το όχημα λειτουργεί μόνο με το απόθεμα της μπαταρίας και μπορεί να ακινητοποιηθεί ξαφνικά.',
            'Μην επιχειρείς συνεχείς μιζιές αν δεν γυρίζει ο κινητήρας.'
          ]
        }
      },
      tires: {
        name: 'Ελαστικά, Ζυγοστάθμιση & Ευθυγράμμιση',
        causes: [
          'Απώλεια βαριδίου ζυγοστάθμισης ή στραβή ζάντα',
          'Απώλεια πίεσης, καρφί ή ανομοιόμορφη φθορά πέλματος',
          'Απορρύθμιση ευθυγράμμισης τροχών'
        ],
        whatItDoes: 'Αποτελεί το μοναδικό σημείο επαφής του αυτοκινήτου με τον δρόμο, εξασφαλίζοντας πρόσφυση, κατευθυντικότητα και σταθερότητα.',
        whyItFails: 'Χτυπήματα σε πεζοδρόμια ή λακκούβες πετούν βαρίδια, στραβώνουν ζάντες, αλλοιώνουν τη γεωμετρία ή προκαλούν φθορά.',
        steps: {
          green: [
            'Έλεγξε την πίεση και των 4 ελαστικών (και της ρεζέρβας) σε κρύα λάστιχα.',
            'Προγραμμάτισε ζυγοστάθμιση και έλεγχο ευθυγράμμισης σε βουλκανιζατέρ.'
          ],
          amber: [
            'Μείωσε ταχύτητα ειδικά σε αυτοκινητόδρομο όπου εντείνεται το τρέμουλο.',
            'Έλεγξε οπτικά τα ελαστικά για καρφί, χαμηλή πίεση ή ανόμοια φθορά πριν συνεχίσεις.',
            'Πήγαινε σύντομα για ζυγοστάθμιση/ευθυγράμμιση πριν φθαρεί πρόωρα το πέλμα.'
          ],
          red: [
            'Μείωσε σταδιακά ταχύτητα χωρίς απότομο τιμόνι ή φρένο και σταμάτα σε ασφαλές σημείο.',
            'Αν υπάρχει σκίσιμο, φούσκα στο πλαϊνό ή ξεφούσκωτο ελαστικό, μην οδηγήσεις ούτε μέτρο με αυτό.',
            'Τοποθέτησε ρεζέρβα ή κάλεσε οδική βοήθεια.'
          ]
        }
      },
      exhaust: {
        name: 'Σύστημα Εξάτμισης, Καταλύτης & DPF',
        causes: [
          'Μπουκωμένο φίλτρο σωματιδίων DPF/GPF ή βαλβίδα EGR',
          'Τρύπιο σπιράλ, σωλήνας ή καζανάκι εξάτμισης',
          'Φθαρμένος καταλύτης ή αισθητήρας διαφορικής πίεσης'
        ],
        whatItDoes: 'Απάγει τα καυσαέρια με ασφάλεια έξω από το όχημα, μειώνει τον θόρυβο και φιλτράρει τους ρύπους.',
        whyItFails: 'Οι συνεχείς μετακινήσεις στην πόλη φράζουν το DPF/EGR, ενώ η υγρασία, η σκουριά και οι κραδασμοί τρυπούν το σπιράλ και τα καζανάκια.',
        steps: {
          green: [
            'Αν έχεις diesel/βενζίνη με φίλτρο σωματιδίων, κάνε μια σταθερή διαδρομή εκτός πόλης για αναγέννηση.',
            'Κλείσε έλεγχο στεγανότητας εξάτμισης και ανάγνωση αισθητήρων.'
          ],
          amber: [
            'Οδήγησε ήπια χωρίς απότομο γκάζι αν το όχημα έχει μπει σε safe mode (μειωμένη ισχύς).',
            'Έλεγξε αν κρέμεται κάποια βάση της εξάτμισης κάτω από το αμάξι.',
            'Πήγαινε σύντομα σε συνεργείο για καθαρισμό DPF/EGR ή επισκευή σπιράλ.'
          ],
          red: [
            'Σταμάτα αμέσως σε ανοιχτό, ασφαλές σημείο και άνοιξε τα παράθυρα αν μυρίζουν καυσαέρια στην καμπίνα (κίνδυνος μονοξειδίου).',
            'Μην συνεχίσεις αν βγαίνει πυκνός καπνός ή αν εξάρτημα της εξάτμισης σέρνεται στην άσφαλτο.',
            'Άφησε το όχημα ακινητοποιημένο μέχρι να ελεγχθεί.'
          ]
        }
      }
    },

    workshopNames: {
      brk1: 'Εξειδίκευση Φρένων Κέντρου',
      brk2: 'Τεχνικό Κέντρο Τροχών & Ανάρτησης',
      brk3: 'Συνεργείο Περιοδικής Φροντίδας',
      eng1: 'Διαγνωστικό Κέντρο Κινητήρα',
      eng2: 'Ηλεκτρονική & Καύση Οχημάτων',
      eng3: 'Γενικό Συνεργείο Πόλης',
      lek1: 'Έλεγχος Κυκλωμάτων & Ψύξης',
      lek2: 'Συνεργείο Στεγανότητας & Λίπανσης',
      lek3: 'Γενική Τεχνική Υποστήριξη',
      trn1: 'Τεχνικοί Κιβωτίου & Συμπλέκτη',
      trn2: 'Επισκευή Μετάδοσης Κίνησης',
      trn3: 'Συνεργείο Ολοκληρωμένου Ελέγχου',
      sus1: 'Εξειδίκευση Αναρτήσεων & Διεύθυνσης',
      sus2: 'Τεχνικό Κέντρο Αμορτισέρ & Πλαισίου',
      sus3: 'Συνεργείο Γεωμετρίας & Αναρτήσεων',
      col1: 'Εξειδίκευση Ψυγείων & Θερμοστατών',
      col2: 'Κέντρο Ψύξης & Κλιματισμού Οχημάτων',
      col3: 'Συνεργείο Μηχανικών & Θερμικών Βλαβών',
      bat1: 'Ηλεκτρολογείο Αυτοκινήτων & Μπαταρίες',
      bat2: 'Κέντρο Δυναμό, Μίζας & Φόρτισης',
      bat3: 'Γενική Ηλεκτρονική & Ηλεκτρική Υποστήριξη',
      tir1: 'Βουλκανιζατέρ & Ζυγοστάθμιση Ακριβείας',
      tir2: 'Κέντρο Ελαστικών & Ευθυγράμμισης 3D',
      tir3: 'Τεχνικό Κέντρο Τροχών & Ζαντών',
      exh1: 'Εξειδίκευση Εξατμίσεων & Καταλυτών',
      exh2: 'Κέντρο Καθαρισμού DPF / EGR & Καυσαερίων',
      exh3: 'Συνεργείο Εξάτμισης & Περιβαλλοντικού Ελέγχου'
    },
    workshopAvailability: {
      brk1: 'Αύριο 09:00',
      brk2: 'Αύριο 11:30',
      brk3: 'Παρασκευή 10:00',
      eng1: 'Αύριο 09:30',
      eng2: 'Μεθαύριο 10:00',
      eng3: 'Παρασκευή 12:00',
      lek1: 'Σήμερα 16:00',
      lek2: 'Αύριο 09:00',
      lek3: 'Μεθαύριο 11:00',
      trn1: 'Αύριο 10:30',
      trn2: 'Μεθαύριο 09:00',
      trn3: 'Παρασκευή 15:00',
      sus1: 'Αύριο 09:30',
      sus2: 'Αύριο 14:00',
      sus3: 'Παρασκευή 11:00',
      col1: 'Σήμερα 16:30',
      col2: 'Αύριο 09:00',
      col3: 'Μεθαύριο 10:30',
      bat1: 'Σήμερα 15:30',
      bat2: 'Αύριο 08:30',
      bat3: 'Αύριο 13:00',
      tir1: 'Σήμερα 17:00',
      tir2: 'Αύριο 09:00',
      tir3: 'Αύριο 12:30',
      exh1: 'Αύριο 10:00',
      exh2: 'Μεθαύριο 09:30',
      exh3: 'Παρασκευή 11:30'
    }
  },

  en: {
    brand: 'AutoSense AI',
    back: 'Back',
    close: 'Close',
    unknown: "I don't know",
    unitKm: 'km',
    unitMin: 'min',
    guestBadge: 'Guest',
    signOut: 'Sign out',
    homeLead: "Before visiting a mechanic, see if it's safe to drive, what's likely wrong, and an indicative cost range.",
    continueGuest: 'Continue as guest',
    continueUser: 'Continue',
    signIn: 'Sign in',
    signUp: 'Sign up',
    signInTitle: 'Sign in to profile',
    signInDesc: 'Sign in with your name or email and password.',
    identifierLabel: 'Name or Email',
    identifierPlaceholder: 'e.g. Elena Papadopoulou or elena@example.com',
    passwordLabel: 'Password',
    passwordPlaceholder: 'At least 4 characters',
    signInSubmitBtn: 'Sign in',
    signInValidationEmpty: 'Enter your name or email and password.',
    signInInvalid: 'No matching profile found or incorrect password.',
    demoBoxDesc: 'Or quickly load the local demo profile (VW Golf 1.4 TSI, 2018).',
    loadDemoBtn: 'Load demo profile',
    signUpTitle: 'New local profile',
    signUpDesc: 'Stored locally on this device.',
    nameLabel: 'Name',
    namePlaceholder: 'e.g. Elena Papadopoulou',
    emailLabel: 'Email',
    emailPlaceholder: 'e.g. elena@example.com',
    createProfileBtn: 'Create profile',
    authValidation: 'Enter a name, valid email address, and password (at least 4 characters).',
    accountExists: 'A profile with this name or email already exists.',
    prototypeNote: 'This is an interactive mockup: audio/photo analysis, workshops, calls, directions, and bookings are simulated or unavailable. Estimates do not replace a mechanic.',

    s1Title: 'Vehicle profile',
    s1Sub: 'Add the basics for a more focused check.',
    quickFillBtn: 'Quick-fill saved vehicle',
    quickFillNote: 'Fills your saved vehicle (never mileage). You can change any field.',
    historyToggle: 'Check history',
    historyEmpty: 'No saved checks yet.',
    vinLabel: 'Vehicle Identification Number (VIN)',
    vinOptional: 'optional',
    vinPlaceholder: '17 characters',
    vinHelpTitle: 'What is a VIN?',
    vinHelpBody: "It's a unique 17-character code for your car. Find it at the lower windshield corner, on the driver's door pillar, or on your registration document. It's optional.",
    vinClearedNotice: 'VIN cleared because vehicle details changed.',
    demoVinsLabel: 'Sample VINs (fictional demo data)',
    makeLabel: 'Make',
    modelLabel: 'Model',
    selectPlaceholder: 'Select...',
    engineLabel: 'Engine',
    transLabel: 'Transmission',
    yearLabel: 'Year',
    yearUpLabel: 'Increase year',
    yearDownLabel: 'Decrease year',
    mileageLabel: 'Mileage',
    mileagePlaceholder: 'e.g. 68500',
    mileageHint: 'Optional. Without mileage, wear estimates stay broader.',
    saveVehicleLabel: 'Save vehicle to profile',
    engineHelpTitle: 'What does engine mean?',
    engineHelpBody: 'Engine size (like 1.4) and fuel or hybrid type narrow down the parts fitted. On EU registration papers, check fields P.1 and P.3.',
    transHelpTitle: 'What is transmission?',
    transHelpBody: "Manual means you shift with a lever and clutch pedal. Automatic shifts on its own. Pick \"I don't know\" if unsure. Usually listed on purchase papers or the owner's manual.",
    transNames: {
      manual: 'Manual',
      automatic: 'Automatic',
      unknown: "I don't know"
    },
    s1Continue: 'Continue to diagram',

    s2Title: 'Where is it coming from?',
    s2Sub: 'Pick as many zones as you like. Tap again to deselect.',
    zoneCounter: (n) => `${n} selected`,
    tooManyZonesWarning: 'Possibly reduced prediction accuracy',
    zonesShort: {
      'wheel-fl': 'Front L',
      'wheel-fr': 'Front R',
      'wheel-rl': 'Rear L',
      'wheel-rr': 'Rear R',
      engine: 'Engine / Front',
      underbody: 'Underbody',
      rear: 'Rear'
    },
    zonesFull: {
      'wheel-fl': 'Front-left wheel',
      'wheel-fr': 'Front-right wheel',
      'wheel-rl': 'Rear-left wheel',
      'wheel-rr': 'Rear-right wheel',
      engine: 'Engine / front',
      underbody: 'Underbody',
      rear: 'Rear'
    },
    noIdeaZone: "I have no idea where it's coming from",
    s2Continue: 'Continue to questions',

    s2bTitle: 'What do you notice?',
    s2bSub: 'Select all that fit.',
    q1Title: 'When does it happen?',
    q2Title: 'What do you feel, hear, or see?',
    whenLabels: {
      idle: 'Idling / parked',
      accel: 'Accelerating',
      braking: 'Braking',
      turning: 'Turning',
      bumps: 'Bumps'
    },
    whatLabels: {
      squeal: 'High-pitched squeal',
      grinding: 'Metallic grinding / clunk',
      vibration: 'Vibration / shaking',
      shift_issue: 'Hard gear shifting',
      power_loss: 'Loss of power',
      cel: 'Check engine light',
      fluid_leak: 'Fluid under the car',
      burning_smell: 'Burning smell',
      start_issue: 'Hard starting / flickering lights'
    },
    summaryCardTitle: 'What your picks point to so far',
    summaryChangeZones: 'Edit zones',
    summaryNoneYet: 'Pick at least one clue above to preview direction.',
    summaryLine: (scenarioName, zoneText) => `Based on ${zoneText}, your clues lean most toward: ${scenarioName}.`,
    summaryUnknownLoc: 'no pinpointed zone',
    s2bContinue: 'Confirm & continue',

    s3Title: 'Evidence & notes',
    s3Sub: 'All optional. Add whatever helps.',
    evBtnImage: 'Image',
    evBtnAudio: 'Audio',
    evBtnFile: 'File',
    evBtnText: 'Describe in words',
    evBackToOptions: 'Back to the 4 options',
    useTestCaseBtn: 'Use test case',
    useTestCaseFileBtn: 'Use test case',
    audioTestCaseLaterToast: 'Audio test case will be added later.',
    testCaseFreeText: 'The front-left wheel squeals when I brake',
    audioIdle: 'Standing by. Nothing records until you press start.',
    audioStart: 'Open microphone',
    audioStop: 'Stop',
    audioLiveLabel: 'Live microphone clip',
    audioSimLabel: 'Simulated sample capture',
    audioFallbackNote: 'Microphone unavailable or blocked — switched to a simulated sample.',
    audioReadyLabel: 'Attached audio',
    audioClear: 'Remove',
    audioSimPresetLabel: 'Or pick a simulated audio sample',
    audioUseSimBtn: 'Use audio sample',
    audioSamples: {
      brake_squeal: 'High-pitched brake squeal',
      engine_rough: 'Rough engine idle / misfire',
      gear_clunk: 'Clunk during gear change',
      suspension_thud: 'Suspension clunk over bumps',
      cooling_fan: 'Loud cooling fan / boiling coolant',
      battery_crank: 'Slow starter cranking on startup',
      tire_hum: 'Wheel hum / shimmy at speed',
      exhaust_rattle: 'Rear exhaust rattle / hiss'
    },
    photoIdle: 'Camera opens only when you ask, or select a sample / test case.',
    photoOpenCam: 'Open camera',
    photoCapture: 'Take photo',
    photoFreezeSample: 'Freeze sample',
    photoRetake: 'Retake',
    photoFallbackNote: 'Camera unavailable or blocked — opened simulated viewfinder.',
    photoSimPresetLabel: 'Simulated photo samples',
    photoUseSimBtn: 'Use photo sample',
    photoSamples: {
      fluid_photo: 'Oil leak under the vehicle (Test case)',
      cel_photo: 'Lit check-engine indicator (Check Engine)',
      temp_high_photo: 'High coolant temperature / steam',
      battery_lamp_photo: 'Red battery warning light on dash',
      tire_wear_photo: 'Worn tire tread / sidewall bulge',
      exhaust_smoke_photo: 'Heavy exhaust smoke / DPF warning'
    },
    filePickLabel: 'Choose file',
    fileSampleName: 'oil_leak.jpg',
    fileSimulatedTag: 'Test case · Oil leak',
    fileRealTag: 'User file',
    freeTextLabel: 'Describe it in your own words',
    freeTextPlaceholder: 'e.g. front-left wheel squeals when I press the brake',
    runDiagBtn: 'Build estimate',
    analyzingTitle: 'Reviewing clues',
    analyzingSub: (veh) => `Combining zones, symptoms, and evidence for: ${veh}`,

    traffic: {
      green: { title: 'Green · Keep driving normally', desc: 'Fine to keep driving and book a routine check.' },
      amber: { title: 'Amber · Drive gently to a shop', desc: 'Take it easy, avoid hard inputs, and get it checked soon.' },
      red: { title: 'Red · Pull over safely', desc: 'Immobilize the vehicle in a safe spot and do not drive it.' }
    },
    whyTitle: 'Why this appeared',
    whyZones: 'Zones',
    whySymptoms: 'Selections',
    whyEvidence: 'Evidence & note',
    whyMileage: 'Mileage',
    whyNoMileage: 'Not provided — wear framing stays broader.',
    whyNoEvidence: 'No evidence or note added.',
    whyPriorityNote: 'Clues were close; safety priority broke the tie.',
    causesTitle: 'Likely causes (indicative split)',
    costNowTitle: 'Indicative cost now',
    costParts: 'Parts',
    costLabor: 'Labor',
    costIgnoredTitle: 'If ignored',
    techToggleClosed: 'Technical note (what it does & why it fails)',
    techToggleOpen: 'Hide technical note',
    techWhatLabel: 'What it does',
    techWhyLabel: 'Why it fails',
    diagDisclaimer: 'This is a mockup estimate, not a mechanic diagnosis.',
    toPlanBtn: 'Action plan',
    newCheckBtn: 'Start new check',

    s5Title: 'Action plan',
    s5Sub: 'Action steps matched to your driving status.',
    seeWorkshopsBtn: 'See workshops',
    s6Title: 'Recommended workshops',
    s6Sub: 'Simulated options with availability, check duration, and actions.',
    backToPlan: 'Back to action plan',
    reviewsWord: 'reviews',
    checkDurationLabel: 'Check',
    btnCall: 'Call',
    btnDirections: 'Directions',
    btnBook: 'Book',
    btnSendReport: 'Send report',
    saveReportBtn: 'Save report',
    savedReportDone: 'Report saved to local history.',
    guestSaveTitle: 'Save report',
    guestSaveDesc: 'Guests have no saved history. Create a local profile here or copy the summary.',
    copySummaryBtn: 'Copy summary',
    copiedToast: 'Summary copied.',
    callModalTitle: 'Simulated call',
    callModalBody: (name, phone) => `Simulating a call to "${name}" (${phone}). No real call is placed.`,
    dirModalTitle: 'Simulated route',
    dirModalBody: (name, dist, mins) => `To "${name}": ${dist} km, roughly ${mins} min in light traffic. Mockup route only.`,
    bookModalTitle: 'Simulated appointment',
    bookDayLabel: 'Day',
    bookSlotLabel: 'Time',
    bookConfirmBtn: 'Confirm booking',
    bookedBadge: (day, slot) => `Booked (simulated): ${day}, ${slot}`,
    sendModalTitle: 'Preview for the mechanic',
    sendConfirmBtn: 'Simulate send',
    sentToast: 'Simulated: summary sent to the workshop.',
    days: ['Tomorrow', 'Day after', 'Friday'],
    slots: ['09:00', '11:30', '15:00', '17:00'],

    scenarios: {
      brakes: {
        name: 'Brakes',
        causes: [
          'Worn brake pads or wear tab',
          'Rotor surface lip or uneven wear',
          'Sticking caliper slide or trapped grit'
        ],
        whatItDoes: 'Turns pedal force into friction against the rotors so each wheel slows predictably.',
        whyItFails: 'Pads thin down over time, rotors groove or overheat, and moisture or grit binds sliding hardware.',
        steps: {
          green: [
            'Drive normally, noting if the sound or pedal feel changes.',
            'Book a pad and rotor thickness check in the next few days.',
            'Avoid spraying cold water onto hot brakes.'
          ],
          amber: [
            'Leave extra following distance and brake early and smoothly.',
            'Avoid riding the brakes down long hills.',
            'Glance at the wheel before setting off for heavy dust or wetness.',
            'Ask a shop to measure pads, rotors, and caliper slides.'
          ],
          red: [
            'Put hazards on and pull over safely without slamming the pedal.',
            'Do not drive on if the pedal sinks, smells acrid, or leaks fluid.',
            'Leave the vehicle parked and do not drive it until inspected.'
          ]
        }
      },
      engine: {
        name: 'Ignition, Fuel & Engine Performance',
        causes: [
          'Worn spark plug or ignition coil',
          'Airflow/pressure sensor (MAF/MAP) or oxygen (lambda) sensor',
          'Fuel injector issue or small vacuum leak'
        ],
        whatItDoes: 'Synchronizes fuel delivery, airflow, and spark so the engine runs smoothly and cleanly.',
        whyItFails: 'Spark plugs and coils degrade under heat, sensors drift with age, or unmetered vacuum air slips in.',
        steps: {
          green: [
            'Check that the fuel cap clicks shut (with the engine off).',
            'Keep driving normally, watching in case the light starts flashing.',
            'Book a fault-code read so the trigger is not left to guesswork.'
          ],
          amber: [
            'Keep revs gentle and avoid hard throttle.',
            'Skip steep climbs or hard passes if the engine stumbles or shudders.',
            'Have ignition, fueling, and sensor data checked soon.'
          ],
          red: [
            'Pull over promptly and shut the engine off to spare the catalyst.',
            'Do not restart if you see smoke, smell burning, or feel heavy shaking.',
            'Keep the vehicle immobilized and do not drive it until checked.'
          ]
        }
      },
      leak: {
        name: 'Fluid leak',
        causes: [
          'Coolant hose joint or clamp seepage',
          'Engine oil gasket or drain plug weep',
          'Brake circuit or gearbox fluid leak'
        ],
        whatItDoes: 'Fluids cool, lubricate, and carry hydraulic pressure across engine, brakes, and gearbox.',
        whyItFails: 'Rubber hoses and seals harden from heat cycles, or fasteners loosen after service.',
        steps: {
          red: [
            'Stop in a safe spot and do not drive further.',
            'Keep clear of hot fluids and closed cooling caps.',
            'Take a photo from a safe distance for the mechanic.',
            'Keep the vehicle immobilized; driving low on oil, coolant, or brake fluid risks major harm.'
          ]
        }
      },
      transmission: {
        name: 'Transmission',
        causes: [
          'Clutch or hydraulic release wear (manual)',
          'Low or aged gearbox fluid, or shift adaptation drift',
          'Selector cables or internal synchro wear'
        ],
        whatItDoes: 'Matches engine power to wheel speed so pull-aways and cruising stay smooth.',
        whyItFails: 'Stop-start traffic wears clutches, fluid breaks down, and linkages lose crisp alignment.',
        steps: {
          green: [
            'Note which gears (such as 1st to 2nd) feel reluctant.',
            'Book a selector and fluid-level check.'
          ],
          amber: [
            'Do not force the shifter; press the clutch all the way where fitted.',
            'Avoid hard launches and towing.',
            'Have clutch, linkage, and gearbox fluid checked soon.'
          ],
          red: [
            'Pull over safely if you smell burning or lose drive.',
            'Do not rev hard when a gear will not engage cleanly.',
            'Keep the vehicle immobilized and do not drive it to prevent heavier damage.'
          ]
        }
      },
      suspension: {
        name: 'Suspension & Steering',
        causes: [
          'Worn control-arm bushings, ball joints, or tie-rod ends',
          'Worn shock absorbers or strut top mounts',
          'Sway bar bushings or drop links'
        ],
        whatItDoes: 'Absorbs road impacts, keeps the tires planted on the tarmac, and translates steering inputs accurately.',
        whyItFails: 'Potholes, speed bumps, and mileage fatigue rubber bushings, ball joints, and shock seals.',
        steps: {
          green: [
            'Note which speeds or road surfaces trigger the knock or pull.',
            'Schedule a lift inspection for suspension play.'
          ],
          amber: [
            'Slow down early before potholes, tram tracks, and speed bumps.',
            'Keep both hands steady on the wheel and avoid sharp swerves.',
            'Have struts, control arms, and steering joints inspected soon.'
          ],
          red: [
            'Slow down immediately and pull over in a safe spot.',
            'Do not drive on if the wheel shakes violently, pulls hard, or a shock is visibly leaking fluid.',
            'Leave the vehicle parked until inspected.'
          ]
        }
      },
      cooling: {
        name: 'Cooling System & Overheating',
        causes: [
          'Stuck thermostat or radiator cooling fan fault',
          'Pressure loss, expansion tank cap, or split coolant hose',
          'Worn water pump'
        ],
        whatItDoes: 'Circulates coolant between the engine block and radiator to hold operating temperature steady.',
        whyItFails: 'Thermostats seize, rubber hoses age under heat cycles, or water-pump impellers wear down.',
        steps: {
          green: [
            'Watch the temperature gauge in traffic and check coolant level only when the engine is stone cold.',
            'Book a cooling-system pressure and fan operation check.'
          ],
          amber: [
            'Turn the cabin heater to maximum heat to draw extra warmth away from the engine.',
            'Drive gently at low revs, avoiding heavy traffic and steep climbs.',
            'Never open the coolant cap while the engine is hot.'
          ],
          red: [
            'Pull over immediately, shut off the engine, and turn on hazard lights.',
            'Stay clear of steam and never open a hot radiator or reservoir cap (scald risk).',
            'Do not restart; overheating can warp the cylinder head or blow the head gasket.'
          ]
        }
      },
      battery: {
        name: 'Battery & Charging System',
        causes: [
          'Weak or aging 12V battery',
          'Insufficient alternator charging or voltage regulator fault',
          'Corroded battery terminals or parasitic drain'
        ],
        whatItDoes: 'Supplies cranking power to the starter and steady voltage to all electronics and lighting.',
        whyItFails: 'Temperature swings and short trips drain battery capacity, while alternator brushes wear over time.',
        steps: {
          green: [
            'Limit very short trips and switch off lights/accessories before shutting down.',
            'Get a quick battery health and alternator charging test.'
          ],
          amber: [
            'Avoid shutting the engine off where a jump-start would be awkward.',
            'Turn off non-essential loads (A/C, heated seats, audio) until you reach an auto electrician.',
            'Check that battery clamps are tight and free of corrosion.'
          ],
          red: [
            'If the red battery light appears while driving or the engine stalls, pull over safely as soon as possible.',
            'Switch off all electrical loads, as the car is running solely on remaining battery reserve and may shut down.',
            'Do not keep cranking the starter repeatedly if the engine will not turn over.'
          ]
        }
      },
      tires: {
        name: 'Tires, Balancing & Alignment',
        causes: [
          'Thrown wheel balance weight or bent rim',
          'Pressure loss, puncture/nail, or uneven tread wear',
          'Wheel alignment out of spec'
        ],
        whatItDoes: 'Provides the sole contact patch with the road for grip, steering stability, and braking.',
        whyItFails: 'Curb strikes and potholes knock off balance weights, bend wheels, shift alignment angles, or damage rubber.',
        steps: {
          green: [
            'Check cold tire pressures across all four wheels (and the spare).',
            'Book a wheel balancing and alignment check at a tire shop.'
          ],
          amber: [
            'Keep highway speeds down where wheel shimmy becomes stronger.',
            'Visually inspect all tires for nails, low pressure, or uneven shoulder wear before driving on.',
            'Have balancing and alignment corrected soon to prevent rapid tread wear.'
          ],
          red: [
            'Ease off the accelerator without sudden steering or hard braking and pull over safely.',
            'If you see a sidewall cut, bulge, or flat tire, do not drive on it at all.',
            'Fit the spare tire or call roadside assistance.'
          ]
        }
      },
      exhaust: {
        name: 'Exhaust System, Catalyst & DPF',
        causes: [
          'Clogged DPF/GPF particulate filter or EGR valve',
          'Cracked flex pipe, exhaust tubing, or muffler',
          'Degraded catalytic converter or differential pressure sensor'
        ],
        whatItDoes: 'Routes exhaust gases safely clear of the cabin, muffles noise, and filters harmful emissions.',
        whyItFails: 'Short city trips clog DPF/EGR passages, while moisture, rust, and vibration crack flex pipes and mufflers.',
        steps: {
          green: [
            'If fitted with a particulate filter, take a steady highway run so active regeneration can complete.',
            'Schedule an exhaust leak and sensor check.'
          ],
          amber: [
            'Drive gently without hard throttle if the car has entered limp/reduced-power mode.',
            'Check underneath to ensure no exhaust hanger has detached.',
            'Visit a shop soon for DPF/EGR servicing or flex-pipe repair.'
          ],
          red: [
            'Pull over immediately in an open, safe area and open windows if exhaust fumes enter the cabin (carbon monoxide hazard).',
            'Do not keep driving if dense smoke pours out or an exhaust section is dragging on the road.',
            'Leave the vehicle immobilized until inspected.'
          ]
        }
      }
    },

    workshopNames: {
      brk1: 'Central Brake Specialists',
      brk2: 'Wheel & Suspension Bay',
      brk3: 'Routine Care Garage',
      eng1: 'Engine Diagnostics Hub',
      eng2: 'Fuel & Ignition Service',
      eng3: 'Neighborhood Auto Care',
      lek1: 'Cooling & Line Check',
      lek2: 'Seals & Lube Workshop',
      lek3: 'General Mechanical Bay',
      trn1: 'Gearbox & Clutch Techs',
      trn2: 'Drivetrain Repair Shop',
      trn3: 'Full-Check Garage',
      sus1: 'Suspension & Steering Specialists',
      sus2: 'Struts & Chassis Tech Center',
      sus3: 'Geometry & Ride Garage',
      col1: 'Radiator & Thermostat Specialists',
      col2: 'Vehicle Cooling & Thermal Care',
      col3: 'Engine Thermal Repair Bay',
      bat1: 'Auto Electrics & Battery Hub',
      bat2: 'Alternator, Starter & Charging Lab',
      bat3: 'Electrical & Electronics Service',
      tir1: 'Precision Tire & Balancing Center',
      tir2: '3D Wheel Alignment & Tires',
      tir3: 'Wheel & Rim Service Bay',
      exh1: 'Exhaust & Catalyst Specialists',
      exh2: 'DPF / EGR & Emissions Center',
      exh3: 'Exhaust & Emissions Garage'
    },
    workshopAvailability: {
      brk1: 'Tomorrow 09:00',
      brk2: 'Tomorrow 11:30',
      brk3: 'Friday 10:00',
      eng1: 'Tomorrow 09:30',
      eng2: 'Day after 10:00',
      eng3: 'Friday 12:00',
      lek1: 'Today 16:00',
      lek2: 'Tomorrow 09:00',
      lek3: 'Day after 11:00',
      trn1: 'Tomorrow 10:30',
      trn2: 'Day after 09:00',
      trn3: 'Friday 15:00',
      sus1: 'Tomorrow 09:30',
      sus2: 'Tomorrow 14:00',
      sus3: 'Friday 11:00',
      col1: 'Today 16:30',
      col2: 'Tomorrow 09:00',
      col3: 'Day after 10:30',
      bat1: 'Today 15:30',
      bat2: 'Tomorrow 08:30',
      bat3: 'Tomorrow 13:00',
      tir1: 'Today 17:00',
      tir2: 'Tomorrow 09:00',
      tir3: 'Tomorrow 12:30',
      exh1: 'Tomorrow 10:00',
      exh2: 'Day after 09:30',
      exh3: 'Friday 11:30'
    }
  }
};