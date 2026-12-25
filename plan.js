// The workouts and the exercise library. No personal data belongs in this file: it gets published.

export const WORKOUTS = ['push', 'pull', 'legs'];
export const LABEL = { push: 'Push', pull: 'Pull', legs: 'Legs' };

// move: movement type, swaps stay inside it
// kind: upper adds 2.5 kg, lower adds 5 kg
// load: barbell | dumbbell | machine | body
export const EX = {
  bench: { name: 'Flat bench press', move: 'hpush', kind: 'upper', load: 'barbell', cue: 'Shoulder blades pinched back, feet flat on the floor.' },
  dbBench: { name: 'Dumbbell bench press', move: 'hpush', kind: 'upper', load: 'dumbbell', cue: 'Lower until your elbows are level with the bench.' },
  chestMachine: { name: 'Machine chest press', move: 'hpush', kind: 'upper', load: 'machine', cue: 'Handles at mid-chest height.' },
  pushUp: { name: 'Push-up', move: 'hpush', kind: 'upper', load: 'body', cue: 'Straight line from head to heels.' },

  dbShoulder: { name: 'Seated dumbbell shoulder press', move: 'vpush', kind: 'upper', load: 'dumbbell', cue: 'Ribs down. Don’t arch your lower back.' },
  shoulderMachine: { name: 'Machine shoulder press', move: 'vpush', kind: 'upper', load: 'machine', cue: 'Back stays on the pad.' },
  inclineDb: { name: 'Incline dumbbell press', move: 'vpush', kind: 'upper', load: 'dumbbell', cue: 'Bench at about 30 degrees.' },
  inclineMachine: { name: 'Incline machine press', move: 'vpush', kind: 'upper', load: 'machine', cue: 'Press up and slightly in.' },
  landmine: { name: 'Landmine press', move: 'vpush', kind: 'upper', load: 'barbell', min: 2.5, cue: 'Count only the plates you add.' },

  lateral: { name: 'Lateral raise', move: 'side', kind: 'upper', load: 'dumbbell', cue: 'Stop at shoulder height, no swinging.' },
  cableLateral: { name: 'Cable lateral raise', move: 'side', kind: 'upper', load: 'machine', cue: 'One arm at a time.' },
  machineLateral: { name: 'Machine lateral raise', move: 'side', kind: 'upper', load: 'machine', cue: 'Lead with the elbows.' },

  pushdown: { name: 'Triceps pushdown', move: 'triceps', kind: 'upper', load: 'machine', cue: 'Elbows stay beside your ribs.' },
  overheadExt: { name: 'Overhead cable extension', move: 'triceps', kind: 'upper', load: 'machine', cue: 'Elbows point forward, neck relaxed.' },
  dipMachine: { name: 'Machine dip', move: 'triceps', kind: 'upper', load: 'machine', cue: 'Shoulders stay down.' },

  pulldown: { name: 'Lat pulldown', move: 'vpull', kind: 'upper', load: 'machine', cue: 'Pull the bar to your upper chest.' },
  neutralPulldown: { name: 'Neutral-grip pulldown', move: 'vpull', kind: 'upper', load: 'machine', cue: 'Palms facing each other.' },
  assistedPullUp: { name: 'Assisted pull-up', move: 'vpull', kind: 'upper', load: 'body', cue: 'Reach the top reps, then use less assistance.' },

  chestRow: { name: 'Chest-supported row', move: 'hpull', kind: 'upper', load: 'machine', cue: 'Chest stays on the pad. Squeeze for one second.' },
  cableRow: { name: 'Seated cable row', move: 'hpull', kind: 'upper', load: 'machine', cue: 'Sit tall and pull to your belly button.' },
  dbRow: { name: 'One-arm dumbbell row', move: 'hpull', kind: 'upper', load: 'dumbbell', perSide: true, cue: 'Flat back, pull towards your hip.' },

  facePull: { name: 'Face pull', move: 'rear', kind: 'upper', load: 'machine', cue: 'Pull to eye level with your chin tucked.' },
  reversePec: { name: 'Reverse pec deck', move: 'rear', kind: 'upper', load: 'machine', cue: 'Soft elbows, shoulders down.' },

  dbCurl: { name: 'Biceps curl', move: 'biceps', kind: 'upper', load: 'dumbbell', cue: 'Elbows still, lower slowly.' },
  cableCurl: { name: 'Cable curl', move: 'biceps', kind: 'upper', load: 'machine', cue: 'Stand tall, no leaning back.' },
  ezCurl: { name: 'EZ-bar curl', move: 'biceps', kind: 'upper', load: 'barbell', min: 5, cue: 'Count the bar and the plates.' },

  boxSquat: { name: 'Box squat', move: 'knee', kind: 'lower', load: 'barbell', cue: 'Lower for 3 seconds. Pick a box high enough that nothing hurts.' },
  squat: { name: 'Back squat', move: 'knee', kind: 'lower', load: 'barbell', start: 60, hidden: true, cue: 'Only as deep as stays pain-free.' },
  legPress: { name: 'Leg press', move: 'knee', kind: 'lower', load: 'machine', cue: 'Stop above the depth that hurts.' },
  goblet: { name: 'Goblet squat', move: 'knee', kind: 'lower', load: 'dumbbell', cue: 'Hold it at your chest, pain-free depth.' },
  stepUp: { name: 'Low step-up', move: 'knee', kind: 'lower', load: 'body', perSide: true, cue: 'Step of 15 to 20 cm, slow on the way down.' },

  rdl: { name: 'Romanian deadlift', move: 'hip', kind: 'lower', load: 'barbell', cue: 'Push your hips back, bar close to your legs.' },
  hipThrust: { name: 'Hip thrust', move: 'hip', kind: 'lower', load: 'barbell', cue: 'Chin tucked. Squeeze your glutes at the top.' },
  backExt: { name: 'Back extension', move: 'hip', kind: 'lower', load: 'body', cue: 'Stop when your body is straight.' },
  pullThrough: { name: 'Cable pull-through', move: 'hip', kind: 'lower', load: 'machine', cue: 'Hips back, then stand tall.' },

  legCurl: { name: 'Leg curl', move: 'curl', kind: 'lower', load: 'machine', cue: 'Lower slowly over 2 to 3 seconds.' },
  lyingCurl: { name: 'Lying leg curl', move: 'curl', kind: 'lower', load: 'machine', cue: 'Hips stay on the pad.' },

  deadBug: { name: 'Dead bug', move: 'trunk', kind: 'lower', load: 'body', perSide: true, range: [8, 8], cue: 'Lower back pressed into the floor.' },
  plank: { name: 'Plank', move: 'trunk', kind: 'lower', load: 'body', secs: true, range: [20, 45], cue: 'Squeeze your glutes, ribs down.' },
  sidePlank: { name: 'Side plank', move: 'trunk', kind: 'lower', load: 'body', secs: true, perSide: true, range: [15, 30], cue: 'Straight line from head to feet.' },
  pallof: { name: 'Pallof press', move: 'trunk', kind: 'lower', load: 'machine', perSide: true, range: [8, 12], step: 2.5, cue: 'Don’t let the cable turn you.' },
};

// small: offered for a refresh when a block ends. Main lifts stay.
export const PLAN = {
  push: [
    { id: 'push1', ex: 'bench', sets: 3, lo: 6, hi: 10, rest: 150 },
    { id: 'push2', ex: 'dbShoulder', sets: 3, lo: 8, hi: 12, rest: 120 },
    { id: 'push3', ex: 'inclineDb', sets: 3, lo: 8, hi: 12, rest: 120, small: true },
    { id: 'push4', ex: 'lateral', sets: 2, lo: 12, hi: 15, rest: 75, small: true },
    { id: 'push5', ex: 'pushdown', sets: 2, lo: 10, hi: 15, rest: 75, small: true },
  ],
  pull: [
    { id: 'pull1', ex: 'pulldown', sets: 3, lo: 8, hi: 12, rest: 120 },
    { id: 'pull2', ex: 'chestRow', sets: 3, lo: 8, hi: 12, rest: 120 },
    { id: 'pull3', ex: 'cableRow', sets: 2, lo: 8, hi: 12, rest: 120, small: true },
    { id: 'pull4', ex: 'facePull', sets: 2, lo: 12, hi: 15, rest: 75, small: true },
    { id: 'pull5', ex: 'dbCurl', sets: 3, lo: 10, hi: 15, rest: 75, small: true },
  ],
  legs: [
    { id: 'legs1', ex: 'boxSquat', sets: 3, lo: 8, hi: 10, rest: 150 },
    { id: 'legs2', ex: 'rdl', sets: 3, lo: 8, hi: 10, rest: 150 },
    { id: 'legs3', ex: 'legPress', sets: 2, lo: 10, hi: 12, rest: 120, small: true },
    { id: 'legs4', ex: 'legCurl', sets: 2, lo: 10, hi: 15, rest: 90, small: true },
    { id: 'legs5', ex: 'deadBug', sets: 2, lo: 8, hi: 8, rest: 45, small: true },
  ],
};

// Stands in for knee exercises on a red or locked day.
export const KNEE_ALT = { id: 'kneeAlt', ex: 'hipThrust', sets: 3, lo: 8, hi: 12, rest: 120 };

export const WARMUP = [
  { name: 'Easy bike', dose: '3 min' },
  { name: 'Hip flexor stretch', dose: '30 s each side' },
  { name: 'Chin tucks', dose: '10 reps' },
  { name: 'Wall sit, pain-free angle', dose: '3 × 30 s', knee: true },
];

export const HOME = [
  { name: 'Chin tucks', dose: '10 reps' },
  { name: 'Glute bridge', dose: '15 reps' },
  { name: 'Wall sit, pain-free angle', dose: '3 × 30 s', knee: true },
  { name: 'Hip flexor stretch', dose: '30 s each side' },
  { name: 'Dead bug', dose: '8 each side' },
];

export const CARDIO = ['Bike', 'Incline walk'];
