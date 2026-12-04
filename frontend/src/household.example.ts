// Template for a household profile. Copy this file to `household.local.ts` (git-ignored) and fill it in.
//
// Without a household.local.ts the app starts as a plain designer: auto-furnish suggests everything from the shared
// catalog and the "what is already at home" tab is hidden.
//
// - ownedUrls: catalog products (matched by their product_url) you already own. Each goes into its room by default
//   instead of a catalog suggestion. Keys are the slots auto-furnish knows (masterBed, sofa, rug, tv, fridge, ...);
//   see `OwnedFurniture` in utils/autoFurnish.ts. Hand-modelled belongings use `owned://...` URLs and stay in your
//   local database (they are left out of the shared catalog snapshot).
// - groups: how the "already at home" tab lists them.
// - apartmentFittings: true to also place fixed fittings specific to one particular apartment (AC soffit, intercom...).
import type { Household } from './utils/ownedItems'

const household: Household = {
  ownedUrls: {
    // masterBed: 'https://shop.example.com/my-bed',
    // sofa: 'owned://living-room/my-sofa',
  },
  extraUrls: [],
  groups: [
    // { label: 'סלון', urls: ['owned://living-room/my-sofa'] },
  ],
  apartmentFittings: false,
}

export default household
