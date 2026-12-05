// Shared types mirroring backend schemas. ALL lengths are centimeters.

export type Category =
  | 'sofa'
  | 'armchair'
  | 'tv_unit'
  | 'coffee_table'
  | 'dining_table'
  | 'chair'
  | 'bed'
  | 'wardrobe'
  | 'storage'
  | 'desk'
  | 'appliance'
  | 'lighting'
  | 'decor'
  | 'other'

export type ModelStatus = 'none' | 'generating' | 'ready' | 'failed'

export interface Product {
  id: number
  store_name: string
  product_url: string
  title: string
  category: Category
  price_ils: number
  width_cm: number
  depth_cm: number
  height_cm: number
  image_url: string
  model_3d_url: string | null
  model_status: ModelStatus
  model_error: string | null
  updated_at: string
}

export type ProductInput = Pick<
  Product,
  'store_name' | 'product_url' | 'title' | 'category' | 'price_ils' | 'width_cm' | 'depth_cm' | 'height_cm' | 'image_url'
>

export interface ModelStatusInfo {
  id: number
  model_status: ModelStatus
  model_3d_url: string | null
  model_error: string | null
}

export interface IngestResult {
  url: string
  status: 'created' | 'updated' | 'failed'
  source: string | null
  product: Product | null
  error: string | null
}

// ---- Scene (plan coordinates: x → right, y → down; plan-y maps to 3D world-z)

export interface Wall {
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
  thicknessCm: number
  /**
   * Room divider without a physical wall (open-plan kitchen / living / hallway): it splits rooms for
   * naming, floors and auto-furnishing, but is not built in 3D, does not block walking or furniture
   * snapping, and cannot hold openings.
   */
  virtual?: boolean
  /** a free-standing column / pillar: never "sealed" to nearby walls like a door gap */
  column?: boolean
}

/** passage = a broken-through stretch of wall: floor to ceiling, no door, no frame */
export type OpeningKind = 'door' | 'window' | 'passage'

export interface Opening {
  id: string
  wallId: string
  kind: OpeningKind
  /** distance from the wall start (x1,y1) to the opening CENTER, along the wall */
  offsetCm: number
  widthCm: number
  heightCm: number
  sillCm: number
}

/** Built-in bathroom/utility fixtures: 3D preview only (no catalog product, no price, not in the shopping list). */
export type FixtureKind =
  | 'toilet' | 'sink' | 'bathtub' | 'shower' | 'washer'
  // room dressing: kitchen worktop run, hanging towels, bath mat, laundry basket, plant, toilet-roll holder
  | 'counter' | 'towel' | 'bath_mat' | 'laundry_basket' | 'plant' | 'toilet_roll'
  // fitted kitchen modules (each one selectable): base doors, 3-drawer bank, oven tower, sink base, dishwasher, wall cabinet, shelf, tiled splashback
  | 'kitchen_base' | 'kitchen_drawers' | 'kitchen_tower' | 'kitchen_sink' | 'kitchen_dishwasher' | 'kitchen_upper' | 'wall_shelf' | 'kitchen_splash'
  // the worktop left over a free space when an under-counter module is deleted (room for a dishwasher / washer of your own)
  | 'kitchen_gap'
  // under-counter housing for a built-in oven: plinth, a 60 cm open niche, a rail under the worktop
  | 'kitchen_oven'
  // fixed building services: tumble dryer, boiler, AC (outdoor unit, mini-split, grille, drywall soffit with linear vent), MAMAD filter unit
  | 'dryer' | 'boiler' | 'ac_condenser' | 'ac_split' | 'ac_grille' | 'soffit' | 'mamad_filter'
  // lighting and wall details: bell pendant, flush dome lamp, small downlight, video intercom, two-tone wall band, balcony marble curb, balcony floor surface
  | 'pendant' | 'ceiling_lamp' | 'downlight' | 'intercom' | 'wall_band' | 'balcony_curb' | 'balcony_floor'
  // the developer's built-ins seen on site: wall-hung bathroom vanity with its mirror, laundry-niche louvre screen,
  // frameless glass balcony railing on a stone curb, natural-stone wall cladding
  | 'vanity' | 'louvre_screen' | 'glass_railing' | 'stone_cladding'
  // electrical points on the walls: double socket, light switch, TV / data outlet
  | 'socket' | 'switch' | 'data_point'

/** Live paint job of a repaintable item (the vintage glass cabinet). `color: null` keeps the original stained oak. */
/** Look of fitted-kitchen modules (all optional; defaults = cream worktop, short bar handles, composite sink, subway tiles). */
export interface KitchenFinish {
  /** worktop colour, e.g. grey quartz '#8f8c88' */
  worktop?: string
  /** door handles: long vertical bars, short horizontal bars, or none (push-to-open / profile) */
  handles?: 'vertical' | 'horizontal' | 'none'
  sink?: 'composite' | 'steel'
  /** splashback tiles: small subway (15x7.5) or large glossy (60x30) */
  splash?: 'subway' | 'large'
}

export interface PaintSettings {
  color: string | null
  /** paint only the carcass and doors, keep the top in natural wood */
  twoTone: boolean
  /** own colour of the drawer fronts (pieces whose fronts differ from the frame); null/absent = their original white */
  frontColor?: string | null
  hardware: 'brass' | 'black' | 'gold' | 'white'
}

export interface PlacedItem {
  id: string
  productId: number
  /** set for preview-only fixtures (productId is 0 and priceIls 0 for these) */
  fixture?: FixtureKind
  /** placed by auto-furnish (not chosen by the user): rebuilt when the walls are re-detected */
  auto?: boolean
  /** height of the item's underside above the floor (wall-mounted TV, hooks, a hob on a worktop); 0 = on the floor */
  elevationCm?: number
  /** colour for fixtures that come in several (towels, bath mat) */
  tint?: string
  /** fitted-kitchen modules: worktop colour, handles, sink and tile style */
  finish?: KitchenFinish
  paint?: PaintSettings
  /** ticked off the shopping list: already bought, so it no longer counts towards what is left to buy */
  purchased?: boolean
  xCm: number
  /** plan-y (maps to world z) */
  zCm: number
  /** clockwise on the 2D plan, degrees */
  rotationDeg: number
  title: string
  storeName: string
  productUrl: string
  priceIls: number
  category: Category
  widthCm: number
  depthCm: number
  heightCm: number
  imageUrl: string
}

export type FloorMaterialId =
  | 'oak'
  | 'walnut'
  | 'herringbone'
  | 'tile_white'
  | 'tile_beige'
  | 'tile_greige'
  | 'moroccan'
  | 'porcelain_gray'
  | 'marble'
  | 'wood_porcelain'
  | 'terrazzo'
  | 'concrete'
  | 'carpet'

export type RoomKind =
  | 'bedroom' | 'master' | 'kids' | 'office' | 'guest' | 'living' | 'dining' | 'kitchen'
  | 'bathroom' | 'toilet' | 'laundry' | 'hallway' | 'balcony' | 'closet' | 'storage' | 'room'

/** Room-name hint read from the plan image (OCR), in plan centimeters. */
export interface RoomHint {
  kinds: string[]
  text: string
  x_cm: number
  y_cm: number
}

/** User/auto choice for the room that contains plan point (x, y). Rooms themselves are derived from the walls. */
export interface RoomStyle {
  x: number
  y: number
  material: FloorMaterialId
  name?: string
  kind?: RoomKind
}

export interface SceneState {
  ceilingHeightCm: number
  walls: Wall[]
  openings: Opening[]
  placedItems: PlacedItem[]
  roomStyles: RoomStyle[]
  /** where north is on the plan: degrees clockwise from the plan's "up" (0 = up is north); for the sun simulation */
  northDeg?: number
}

export interface ProjectSummary {
  id: number
  name: string
  updated_at: string
}

export interface ProjectRead {
  id: number
  name: string
  floorplan_image_url: string | null
  pixels_per_cm: number | null
  scene: SceneState
  updated_at: string
}

export interface FloorplanUploadResult {
  url: string
  width_px: number
  height_px: number
}

export type Tool = 'select' | 'calibrate' | 'wall' | 'divider' | 'column' | 'opening' | 'ruler'
export type ViewMode = '2d' | 'split' | '3d'
/** For type 'room' the id is `${x}:${y}` — a plan point inside the room */
export type Selection = { type: 'wall' | 'opening' | 'item' | 'room'; id: string } | null

export interface ModelState {
  status: ModelStatus
  url: string | null
  error: string | null
}

export interface Point {
  x: number
  y: number
}

export interface DetectedWall {
  x1: number
  y1: number
  x2: number
  y2: number
  thicknessCm: number
  openings: { kind: OpeningKind; offsetCm: number; widthCm: number; heightCm: number; sillCm: number }[]
}
