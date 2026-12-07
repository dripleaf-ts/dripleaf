










import { BLOCKS } from "./blocks"
import { ITEMS } from "./items"


export const ITEM_NAMES: readonly string[] = ITEMS


export const BLOCK_NAMES: readonly string[] = BLOCKS.map((block) => block.name)


export const ENTITY_TYPE_NAMES: readonly string[] = [
  "acacia_boat", "acacia_chest_boat", "allay", "area_effect_cloud", "armadillo", "armor_stand",
  "arrow", "axolotl", "bamboo_chest_raft", "bamboo_raft", "bat", "bee", "birch_boat",
  "birch_chest_boat", "blaze", "block_display", "bogged", "breeze", "breeze_wind_charge", "camel",
  "camel_husk", "cat", "cave_spider", "cherry_boat", "cherry_chest_boat", "chest_minecart",
  "chicken", "cod", "copper_golem", "command_block_minecart", "cow", "creaking", "creeper",
  "cushion", "dark_oak_boat", "dark_oak_chest_boat", "dolphin", "donkey", "dragon_fireball",
  "drowned", "egg", "elder_guardian", "enderman", "endermite", "ender_dragon", "ender_pearl",
  "end_crystal", "evoker", "evoker_fangs", "experience_bottle", "experience_orb", "eye_of_ender",
  "falling_block", "fireball", "firework_rocket", "fox", "frog", "furnace_minecart", "ghast",
  "happy_ghast", "giant", "glow_item_frame", "glow_squid", "goat", "guardian", "hoglin",
  "hopper_minecart", "horse", "husk", "illusioner", "interaction", "iron_golem", "item",
  "item_display", "item_frame", "jungle_boat", "jungle_chest_boat", "leash_knot", "lightning_bolt",
  "llama", "llama_spit", "magma_cube", "mangrove_boat", "mangrove_chest_boat", "mannequin",
  "marker", "minecart", "mooshroom", "mule", "nautilus", "oak_boat", "oak_chest_boat", "ocelot",
  "ominous_item_spawner", "painting", "pale_oak_boat", "pale_oak_chest_boat", "panda", "parched",
  "parrot", "phantom", "pig", "piglin", "piglin_brute", "pillager", "polar_bear", "poplar_boat",
  "poplar_chest_boat", "splash_potion", "lingering_potion", "pufferfish", "rabbit", "ravager",
  "salmon", "sheep", "shulker", "shulker_bullet", "silverfish", "skeleton", "skeleton_horse",
  "slime", "small_fireball", "sniffer", "snowball", "snow_golem", "spawner_minecart",
  "spectral_arrow", "spider", "spruce_boat", "spruce_chest_boat", "squid", "stray", "strider",
  "sulfur_cube", "tadpole", "text_display", "tnt", "tnt_minecart", "trader_llama", "trident",
  "tropical_fish", "turtle", "vex", "villager", "vindicator", "wandering_trader", "warden",
  "wind_charge", "witch", "wither", "wither_skeleton", "wither_skull", "wolf", "zoglin", "zombie",
  "zombie_horse", "zombie_nautilus", "zombie_villager", "zombified_piglin", "player",
  "fishing_bobber",
]


export const BIOME_NAMES: readonly string[] = [
  "badlands", "bamboo_jungle", "basalt_deltas", "beach", "birch_forest", "cherry_grove",
  "cold_ocean", "crimson_forest", "dappled_forest", "dark_forest", "deep_cold_ocean", "deep_dark",
  "deep_frozen_ocean", "deep_lukewarm_ocean", "deep_ocean", "desert", "dripstone_caves",
  "end_barrens", "end_highlands", "end_midlands", "eroded_badlands", "flower_forest", "forest",
  "frozen_ocean", "frozen_peaks", "frozen_river", "grove", "ice_spikes", "jagged_peaks", "jungle",
  "lukewarm_ocean", "lush_caves", "mangrove_swamp", "meadow", "mushroom_fields", "nether_wastes",
  "ocean", "old_growth_birch_forest", "old_growth_pine_taiga", "old_growth_spruce_taiga",
  "pale_garden", "plains", "river", "savanna", "savanna_plateau", "small_end_islands",
  "snowy_beach", "snowy_plains", "snowy_slopes", "snowy_taiga", "soul_sand_valley",
  "sparse_jungle", "stony_peaks", "stony_shore", "sulfur_caves", "sunflower_plains", "swamp",
  "taiga", "the_end", "the_void", "warm_ocean", "warped_forest", "windswept_forest",
  "windswept_gravelly_hills", "windswept_hills", "windswept_savanna", "wooded_badlands",
]


export const ATTRIBUTE_NAMES: readonly string[] = [
  "air_drag_modifier", "armor", "armor_toughness", "attack_damage", "attack_knockback",
  "attack_speed", "below_name_distance", "block_break_speed", "block_interaction_range",
  "bounciness", "burning_time", "camera_distance", "explosion_knockback_resistance",
  "entity_interaction_range", "fall_damage_multiplier", "flying_speed", "follow_range",
  "friction_modifier", "gravity", "jump_strength", "knockback_resistance", "luck",
  "max_absorption", "max_health", "mining_efficiency", "movement_efficiency", "movement_speed",
  "name_tag_distance", "oxygen_bonus", "safe_fall_distance", "scale", "sneaking_speed",
  "spawn_reinforcements", "step_height", "submerged_mining_speed", "sweeping_damage_ratio",
  "tempt_range", "water_movement_efficiency", "waypoint_transmit_range", "waypoint_receive_range",
]


export const MOB_EFFECT_NAMES: readonly string[] = [
  "speed", "slowness", "haste", "mining_fatigue", "strength", "instant_health", "instant_damage",
  "jump_boost", "nausea", "regeneration", "resistance", "fire_resistance", "water_breathing",
  "invisibility", "blindness", "night_vision", "hunger", "weakness", "poison", "wither",
  "health_boost", "absorption", "saturation", "glowing", "levitation", "luck", "unluck",
  "slow_falling", "conduit_power", "dolphins_grace", "bad_omen", "hero_of_the_village", "darkness",
  "trial_omen", "raid_omen", "wind_charged", "weaving", "oozing", "infested",
  "breath_of_the_nautilus",
]


export const MENU_NAMES: readonly string[] = [
  "generic_9x1", "generic_9x2", "generic_9x3", "generic_9x4", "generic_9x5", "generic_9x6",
  "generic_3x3", "crafter_3x3", "anvil", "beacon", "blast_furnace", "brewing_stand", "crafting",
  "enchantment", "furnace", "grindstone", "hopper", "lectern", "loom", "merchant", "shulker_box",
  "smithing", "smoker", "cartography_table", "stonecutter",
]


export const PARTICLE_TYPE_NAMES: readonly string[] = [
  "angry_villager", "block", "block_marker", "bubble", "sulfur_bubbles", "noxious_gas",
  "noxious_gas_cloud", "geyser", "geyser_base", "geyser_poof", "geyser_plume", "cloud",
  "copper_fire_flame", "crit", "damage_indicator", "dragon_breath", "dripping_lava",
  "falling_lava", "landing_lava", "dripping_water", "falling_water", "dust",
  "dust_color_transition", "effect", "elder_guardian", "enchanted_hit", "enchant", "end_rod",
  "entity_effect", "explosion_emitter", "explosion", "gust", "small_gust", "gust_emitter_large",
  "gust_emitter_small", "sonic_boom", "falling_dust", "firework", "fishing", "flame", "infested",
  "cherry_leaves", "pale_oak_leaves", "red_poplar_leaves", "orange_poplar_leaves",
  "yellow_poplar_leaves", "tinted_leaves", "sculk_soul", "sculk_charge", "sculk_charge_pop",
  "soul_fire_flame", "soul", "flash", "happy_villager", "composter", "heart", "instant_effect",
  "item", "vibration", "trail", "pause_mob_growth", "reset_mob_growth", "item_slime",
  "item_cobweb", "item_snowball", "large_smoke", "lava", "mycelium", "note", "poof", "portal",
  "rain", "smoke", "white_smoke", "sneeze", "spit", "squid_ink", "sweep_attack",
  "totem_of_undying", "underwater", "splash", "witch", "bubble_pop", "current_down",
  "bubble_column_up", "nautilus", "dolphin", "campfire_cosy_smoke", "campfire_signal_smoke",
  "dripping_honey", "falling_honey", "landing_honey", "falling_nectar", "falling_spore_blossom",
  "ash", "crimson_spore", "warped_spore", "spore_blossom_air", "dripping_obsidian_tear",
  "falling_obsidian_tear", "landing_obsidian_tear", "reverse_portal", "white_ash", "small_flame",
  "snowflake", "dripping_dripstone_lava", "falling_dripstone_lava", "dripping_dripstone_water",
  "falling_dripstone_water", "glow_squid_ink", "glow", "wax_on", "wax_off", "electric_spark",
  "scrape", "shriek", "egg_crack", "dust_plume", "trial_spawner_detection",
  "trial_spawner_detection_ominous", "vault_connection", "dust_pillar", "ominous_spawning",
  "raid_omen", "trial_omen", "block_crumble", "firefly", "sulfur_cube_goo",
]


export function blockTypeName(id: number): string | undefined {
  return BLOCK_NAMES[id]
}


export function entityTypeName(id: number): string | undefined {
  return ENTITY_TYPE_NAMES[id]
}


export function biomeName(id: number): string | undefined {
  return BIOME_NAMES[id]
}


export function attributeName(id: number): string | undefined {
  return ATTRIBUTE_NAMES[id]
}


export function mobEffectName(id: number): string | undefined {
  return MOB_EFFECT_NAMES[id]
}


export function menuName(id: number): string | undefined {
  return MENU_NAMES[id]
}


export function particleTypeName(id: number): string | undefined {
  return PARTICLE_TYPE_NAMES[id]
}

