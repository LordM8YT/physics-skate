// Alle fysikkparametere samlet her, så de er lette å justere.
// Enheter: meter, kg, sekunder, Newton.

export const PHYSICS = {
  gravity: -9.81,
  stepHz: 120,          // fast fysikksteg (høyere = mer stabil for små hjul)
  maxStepsPerFrame: 6,  // hindrer "spiral of death" ved lav FPS
};

export const BOARD = {
  // Deck (planken). Lang akse = X (fremover).
  length: 0.80,
  width: 0.21,
  thickness: 0.025,
  mass: 2.2,            // brett + trucks
  friction: 0.6,        // deck mot underlag (ved slides/fall)

  // Hjul (raycast-hjul via Rapier sin vehicle controller)
  wheelRadius: 0.028,
  wheelbase: 0.36,      // halv avstand mellom trucks langs X
  trackHalf: 0.075,     // halv avstand mellom hjul på samme truck
  truckHeight: 0.055,   // hvor langt under decket akslingen henger
  suspensionRest: 0.02,
  suspensionTravel: 0.03,
  // Rapier skalerer fjærkraft med chassis-masse: likevekt-kompresjon ≈ g / (4 * stiffness)
  suspensionStiffness: 400,
  suspensionCompression: 12,
  suspensionRelaxation: 14,
  maxSuspensionForce: 4000,
  frictionSlip: 2.5,      // grep fremover
  sideFriction: 1,        // grep sideveis. Over ~2 blir det ustabilt (overkorrigerer) med rytterens masse. Lavere = mer skrens

  angularDamping: 0.4,
};

// Rytterens vekt. Fase 2: en samlet masse lavt på decket (stabilt).
// Fase 4 erstatter dette med en leddet fysisk rytter som må balansere selv.
export const RIDER = {
  mass: 70,
  comHeight: 0.08,          // over deck-senter. Lavt nå; høyere = lettere å velte
  // kg·m² (roll, yaw, pitch). Effektiv treghet brettet "kjenner" – lavere enn en stiv person fordi beina bøyer.
  // NB: pitch < ~2 gjør fjæringsdempingen ustabil (brettet "galopperer");
  //     pitch > ~6 gjør at brettet ikke rekker å vippe opp i quarter pipen i høy fart (trucken smeller i).
  inertia: { x: 6, y: 2, z: 4 },
};

// Bevegelse: alt skjer via krefter/impulser på kroppen eller via hjulene.
export const MOVE = {
  // Fotdytt: ett spark gir fartsøkning dv, mindre jo raskere du ruller.
  pushDV: 1.5,              // m/s per spark fra stillestående
  pushMaxSpeed: 7.5,        // m/s – over dette gir dytt ingenting
  pushDuration: 0.22,       // s – kraften spres over så lang tid
  pushInterval: 0.65,       // s – minste tid mellom spark (hold W = gjentatte spark)
  minWheelsToPush: 3,

  // Lene: rytterens føtter ruller decket mot en ønsket tilt (PD-regulator med
  // begrenset dreiemoment). Trucks svinger ut fra FAKTISK tilt, ikke fra input.
  // Fase 4: dette dreiemomentet kommer fra rytterens ankler/ledd i stedet.
  leanRate: 6,              // 1/s – hvor fort rytteren flytter vekten
  maxTilt: 0.075,           // rad (~4°) ønsket tilt ved full lene
  tiltFF: 600,              // N·m/rad – foroverkobling (≈ fjæringens rullestivhet)
  tiltKp: 900,              // N·m/rad
  tiltKd: 120,              // N·m·s/rad
  maxRollTorque: 90,        // N·m – hvor hardt føttene kan rulle decket
  // Trucks: styrevinkel = tilt * truckGain (som ekte trucks med skrå kingpin).
  truckGain: 3.0,
  maxSteer: 0.22,           // rad per truck
  maxLateralG: 0.7,         // rytteren kan ikke lene seg mer enn dette i sving (begrenser styring i fart)
  wheelbaseHalf: 0.36,      // for svingradius: R = wheelbaseHalf / tan(steer)

  // Kick-turn ved nesten stillstand (snu på stedet)
  pivotSpeed: 0.8,          // m/s – under dette styrer lene rotasjon i stedet for tilt
  pivotRate: 2.5,           // rad/s ønsket rotasjonsfart
  pivotGain: 30,            // N·m per rad/s
  maxPivotTorque: 25,       // N·m

  // Motstand
  rollingResistance: 0.015, // Crr, uretanhjul på betong ~0.01–0.02
  airDragCdA: 0.45,         // m² (stående person)
  airDensity: 1.2,
  brakeDecel: 3.5,          // m/s² ved fotbrems (S)
};

export const SPAWN = { x: 0, y: 0.3, z: 0 };

// Kollisjonsgrupper (Rapier: øvre 16 bit = medlemskap, nedre 16 bit = hva den kolliderer med)
export const GROUPS = {
  BOARD: 0x0002,
  RIDER: 0x0004,
};
export const groups = (member, filter) => (member << 16) | (filter & 0xffff);

// Rytteren som egen kropp i lufta (fase 3a). På bakken er massen lagt inn i brettet (se RIDER).
export const AIR = {
  // Kroppen i lufta: kapsel omtrent like stor som figuren (1,6 m)
  radius: 0.18,
  halfHeight: 0.62,
  footToCom: 0.80,          // m fra fotsåle til tyngdepunkt
  deckTop: 0.0125,          // m fra deck-senter til overflaten

  // Pop (ollie). Hold = huk deg, slipp = pop. Lengre huk = høyere (opp til crouchMax).
  crouchMin: 0.0,           // s
  crouchMax: 0.3,           // s for fullt pop
  minPop: 0.6,              // andel pop ved helt kort trykk
  riderJump: 3.0,           // m/s opp for rytteren ved fullt pop (~0.46 m)
  boardPop: 3.6,            // m/s opp for brettet (halen slår i bakken)
  popPitch: 9,              // rad/s nese-opp fra halesmekket
  minWheelsToPop: 3,

  // Føttene styrer brettet i lufta (hastighetsnivå-fjær, virker på brettet; motkraft på rytteren)
  guideDelay: 0.07,         // s etter pop før forfoten begynner å rette ut brettet
  guidePosK: 420,           // 1/s²
  guidePosD: 36,            // 1/s
  guideRotK: 260,           // 1/s²
  guideRotD: 28,            // 1/s
  guideRange: 0.35,         // m – lenger unna mister føttene brettet
  guideGripAngle: 60,       // grader – ligger brettet mer skjevt enn dette, har føttene ikke tak (grip-tapen vender bort)
  guideMaxAngAcc: 220,      // rad/s² – så sterkt kan føttene vri brettet

  // Fange / lande
  catchDist: 0.15,          // m fot–deck (rytteren står på når hjulene er nede og føttene er så nær)
  legAbsorb: 0.85,          // andel av farten inn mot underlaget som beina tar opp ved landing
  catchAngle: 30,           // grader mellom brett og rytter
  landMaxAngle: 40,         // grader brett-opp mot verden-opp ved fang
  landMaxSlip: 2.5,         // m/s ulik horisontal fart rytter/brett
  landMaxCrab: 40,          // grader – brettet må peke langs fartsretningen (nese eller hale først)
  landCrabMinSpeed: 1.2,    // m/s – under dette spiller retningen ingen rolle

  // Rotasjon i lufta (armsving). NB: arcade-hjelp, ikke bevaring av spinn.
  spinRate: 8,              // rad/s
  spinGain: 10,             // N·m per rad/s
  maxSpinTorque: 45,

  // Fall
  bailTiltDeg: 70,          // på bakken: brettet tippet mer enn dette i bailTime => fall
  bailTime: 0.25,
  respawnTime: 2.5,         // s etter fall før du står på brettet igjen
};

// Flip-triks (fase 3b). Flikk-retning: 0° = rett opp, + = høyre.
//  |vinkel| ≤ ollieCone          -> ollie
//  ≤ flipCone                     -> venstre = kickflip, høyre = heelflip (rotasjon rundt brettets lengdeakse)
//  ≤ shoveCone                    -> shove-it (svakt flikk) / pop shove-it (hardt) (rotasjon rundt brettets loddakse)
//  nedover                        -> ingenting (manual kommer i 3c)
export const TRICK = {
  ollieCone: 20,
  flipCone: 65,
  shoveCone: 120,
  flipRate: [20, 32],       // rad/s ved power 0..1  (360° på ~0.25 s ved middels flikk)
  shoveRate: [13, 20],      // rad/s
  shovePopLow: 0.55,        // pop-styrke for vanlig shove-it (svakt flikk)
  shovePowerSplit: 0.55,    // power under dette = shove-it, over = pop shove-it
  flipPitchScale: 0.3,      // flip-triks får mindre nese-opp enn ollie
  flipBoardPop: 1.05,       // brettets pop i forhold til rytterens hopp (holder brettet ved føttene)
  catchWindow: 40,          // grader – hvor nær en hel rotasjon brettet må være for å bli fanget
  catchSlap: 0.15,          // andel av brettets egen rotasjon som er igjen etter at føttene slår ned
  catchFlatten: 0.08,       // s – føttene presser brettet flatt på så kort tid etter fang
  catchYaw: 35,             // grader – brettet må peke langs rytteren (nese eller hale fremover)
};

// Manual (fase 3c). Rytteren flytter vekten over baktrucken (manual) eller fremtrucken (nose manual).
// Spilleren finner balansepunktet med W/S (stikke opp/ned): W = vekt frem, S = vekt bak.
// Uten hjelp er det en invertert pendel (tyngdepunktet ligger over akselen) – assist gjør det spillbart.
export const MANUAL = {
  cone: 150,                // flikk med |vinkel| ≥ dette = manual (rett ned)
  noseCone: 120,            // 120–150° (ned-skrått) = nose manual
  minSpeed: 0.5,            // m/s
  kick: 2.8,                // rad/s vipp når du går inn i manualen
  shiftRange: 0.06,         // m – hvor langt spilleren kan flytte vekten frem/tilbake rundt balansepunktet
  balanceFactor: 0.96,      // andel av vektens moment rundt akselen som vektforskyvningen opphever
                            // (<1 fordi tyngdepunktet havner bak akselen når brettet vipper)
  targetLift: 9,            // grader – balansepunktet assist trekker mot
  assistK: 130,             // N·m/rad – hjelp mot balansepunktet (0 = ingen hjelp). Uten input faller du etter ~1,5 s
  dampK: 40,                // N·m·s/rad
  maxLift: 32,              // grader – mer enn dette = du går bakover/over nesen (fall)
  dropTime: 0.12,           // s med alle fire hjul nede = manualen er slutt
};

// Grinds (fase 3c). Hangerne ligger fysisk på rail/ledge-kanten. Hjulene på hver side "låser" brettet
// sideveis (modellert som sidesperre så lenge brettet ikke tipper for langt). Spilleren balanserer med A/D.
export const GRIND = {
  probeMargin: 0.06,        // m – hvor nær hangeren må være kanten for å regnes som på (railen kan ligge mellom hjulene)
  lockRange: 0.1,           // m – sideveis avvik før hjulene ikke lenger holder brettet på (hjulene står ±0.09 m ut)
  lockK: 500,               // 1/s² sidesperre
  lockD: 45,                // 1/s
  yawK: 120,                // 1/s² rett opp brettet langs kanten (begge hangere på)
  yawD: 18,
  leanOffset: 0.1,          // m – spillerens sideveis vektforskyvning (A/D)
  assistK: 60,              // N·m/rad – hjelp mot balanse (0 = ingen). Lavere enn tyngdens velte-moment (~106) => må balanseres
  ledgeInset: 0.045,        // m – på ledge sitter hangeren så langt innenfor kanten (indre hjul på toppen)
  dampK: 30,                // N·m·s/rad
  maxTilt: 35,              // grader – mer enn dette og hjulene slipper (du detter av)
  endTime: 0.25,            // s uten kontakt = grinden er slutt (små sprett etter landing teller ikke)
  boardslideMaxAlign: 0.6,  // |cos| mellom brett og kant: under dette = brettet står på tvers (boardslide)
};
