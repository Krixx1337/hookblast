export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;

/**
 * Units: px, seconds, y down. `Ticks` are 1/60 s. `Keep` values are per-tick multipliers,
 * written out because Math.pow can differ between browser engines. Each weapon's own numbers sit
 * at the top of its file in weapons/.
 */
export const TUNING = {
  player: {
    halfSize: 14,
    gravity: 1250,
    maxFallSpeed: 1800,
    maxSpeed: 2400,
    runSpeed: 500,
    runAcceleration: 5000,
    /** 0.5 per 1/50 s. */
    groundFrictionKeep: 0.5612310241546865,
    jumpSpeed: 660,
    airJumpBoost: 250,
    airJumpMinSpeed: 600,
    /** An air jump alone never carries the player past this, just under slam.playerSpeed. */
    airJumpSpeedCap: 845,
    airJumps: 1,
    coyoteTicks: 6,
    jumpBufferTicks: 6,
    airSpeed: 250,
    airAcceleration: 3750,
    /** 0.95 per 1/50 s. */
    airFrictionKeep: 0.9581562520238902,
    moveDeadzone: 0.15,
    groundProbe: 2,
    /** Reach for ground control and jumping at the start of a tick. */
    groundControlProbe: 5,
    respawnTicks: 24,
    /** Counts from the player's first input after spawning. */
    spawnProtectionTicks: 90,
  },
  hook: {
    // Terrain: Teeworlds values, matching TEE_PHYSICS_TUNING in packages/physics.
    range: 380,
    /** The tip starts this far out, so it ignores a solid you are pressed against. */
    launchOffset: 42,
    flySpeed: 4000,
    pull: 7500,
    /** A pull that would raise speed past this is ignored. */
    dragSpeed: 750,
    /** No pull closer than this. */
    minDistance: 46,
    downwardPull: 0.3,
    sidewaysPullHeld: 0.95,
    sidewaysPull: 0.75,
    // Bodies.
    bodyPadding: 14,
    bodyPullSpeed: 900,
    /** How fast the slack from hooking a body's near edge at full range is taken in. */
    slackTicks: 12,
    lightMass: 1.5,
    reelSpeed: 1400,
    reelSidewaysKeep: 0.8,
    heavyReelSpeed: 900,
    catchPadding: 12,
    holdDistance: 30,
    throwSpeed: 900,
    throwRecoil: 60,
    throwIgnoreTicks: 15,
    /** Aim assist rotates by one degree per step. */
    assistSteps: 10,
    assistMinCos: 0.984807753,
    degreeCos: 0.9998476951563913,
    degreeSin: 0.01745240643728351,
  },
  /** Being pulled at a moving point: a hooked body or a vortex. */
  pull: {
    /** Above this the pull may only cost `fastKeep` per tick; below it, it brakes normally. */
    brakeSpeed: 600,
    /** 0.5 per second. */
    fastKeep: 0.988514,
    centreDistance: 46,
    /** Pull fades in over this distance past centreDistance so resting there doesn't jitter. */
    softness: 30,
    centreKeep: 0.88,
  },
  weapon: {
    /** A tap this long before a weapon is ready still fires it. */
    fireBufferTicks: 6,
    /** One shot this soon after a ground jump may count as part of it. */
    jumpBoostTicks: 6,
  },
  slam: {
    baseSpeed: 600,
    speedPerDamage: 5,
    minSpeed: 800,
    playerSpeed: 850,
    killKeep: 0.92,
    bounceKeep: 0.7,
    /** Extra reach so near misses at speed count. */
    padding: 6,
    ownedSeconds: 1.5,
    /** A slow player nudges light bodies no faster than this. */
    shoveSpeed: 500,
  },
  bodies: {
    maxSpeed: 3300,
    maxFallSpeed: 1800,
    gravity: 1250,
    terrainBounce: 0.35,
    bodyBounce: 0.5,
    groundKeep: 0.88,
    /** Ground bounces slower than this just stop. */
    restSpeed: 90,
    respawnTicks: 120,
    respawnDistance: 600,
    /** One drone and one crate always start this close to the player, in plain sight. */
    firstSightDistance: 700,
    drone: { count: 6, radius: 14, mass: 0.5, health: 50 },
    bruiser: { count: 2, radius: 26, mass: 3, health: 150 },
    crate: { count: 8, radius: 14, mass: 0.3, health: 40 },
  },
  drone: {
    driftSpeed: 45,
    returnSpeed: 90,
    homeRadius: 90,
    acceleration: 150,
    /** Settles after a blast at this per-tick rate once it is no longer a projectile. */
    brakeKeep: 0.94,
    wanderMinTicks: 60,
    wanderMaxTicks: 150,
  },
  bruiser: {
    walkSpeed: 90,
    walkAcceleration: 900,
    noticeX: 620,
    noticeY: 150,
    windupTicks: 42,
    chargeSpeed: 760,
    chargeAcceleration: 6000,
    chargeTicks: 80,
    stunTicks: 90,
    cooldownTicks: 60,
    /** Together below slam.playerSpeed, so being hit never turns the player into a slam. */
    knockX: 700,
    knockY: 440,
    hitProtectionTicks: 150,
    /** Patrolling bruisers walk away from the player spawn inside this distance. */
    spawnClearance: 1200,
  },
  chain: {
    groundTicks: 24,
    hangTicks: 90,
    /** Hooked and drifting slower than this counts as hanging: air time pauses. */
    hangSpeed: 200,
    /** Hanging jitters, so it is judged on velocity averaged over about 1 / (1 - this) ticks. */
    driftKeep: 0.92,
  },
} as const;
