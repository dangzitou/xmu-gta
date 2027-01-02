import type { Pad } from './landform'

// OSM way 1472969115. Angle from south towards west, in radians.
// Shared with the Blender generator through bamin_ground.mjs.
export const rangePlan={
 x:699.585,z:-1074.126,start:5.6*Math.PI/180,step:1.54*Math.PI/180,
 count:30,deepCount:8,radius:119.45,front:3.28,back:3.29,deepBack:7.55,
 deckTop:.036,matTop:.0685,matX:.16,matY:1.35,matWidth:1.91,matDepth:2.66
}

// OSM way 1503330499 (© OpenStreetMap contributors, ODbL). Level only
// the diagonal roof outline, leaving the roadside trees on their slope.
export const stationApron=[[842.5,-882.5],[838,-889.2],[808.4,-869.3],[813,-862.6]] as const

// The concrete base and the pod centres are from OSM ways 1503330503
// and 1503330507–517 (© OpenStreetMap contributors, ODbL). Keep the
// planting and Blender frames in the same survey as the levelled pad.
export const glasshouse=[[914.9,-879.6],[904.8,-879.7],[904.5,-859.8],[914.7,-859.7]] as const
// Single span west of the glasshouse, OSM way 1503330502 (same licence).
export const tunnelFootprint=[[920.2,-923.3],[910.2,-923.2],[910.6,-893.2],[920.5,-893.3]] as const
export const podCentres=[
 [898.28,-879.03],[898.06,-870.92],[889.56,-879.53],[889.35,-871.24],
 [881.78,-879.53],[881.28,-871.31],[873.39,-879.23],[872.49,-871.25],
 [864.61,-879.68],[864.73,-871.68],[864.96,-864.02]
] as const

// Blender westings, like baminPaths. Stop the walkable centrelines
// short of each foundation. The outermost door needs its own dogleg.
const lane=875.4
export const greenhousePaths=[
 [[854,lane],[903.7,lane]],
 [[903.7,879.4],[903.7,859.9]],
 [[903.7,879.4],[903.7,885.6],[915.55,885.6],[915.55,892.6]],
 ...podCentres.map(([x,z])=>-z<868
  ?[[869,lane],[869,867.6],[x,867.6],[x,-z+2.87]]
  :[[x,lane],[x,-z+Math.sign(lane+z)*2.87]])
]

// Westing is negative Z. The grade comes from the same filtered field
// as Lingyun Road. The timber shelter sits on the Swan Pond bank ledge.
export function baminPads(grade:(x:number,z:number)=>number):Pad[]{
 const golf=grade(595,-1125)
 // The Swan Pond bank also reaches the front of the station. Use the
 // same ledge so its shoreline blend cannot tilt the door thresholds.
 const ledge=12.695786685943592
 return [
  {id:'Engineering',bounds:[711,798,-1012,-890],height:grade(755,-951),transition:7},
  {id:'CompositeLab',bounds:[808,871,-1014,-936],height:grade(839,-975),transition:6},
  {id:'BaminYuan',bounds:[1046,1069,-694,-658],height:grade(1057,-676),transition:6},
  {id:'Glasshouse',bounds:[904,915,-880,-859],outline:glasshouse,
   height:grade(910,-870),transition:4.6},
  // The western gable is just two metres from the bend.
  {id:'GrowTunnel',bounds:[910,921,-924,-893],outline:tunnelFootprint,
   height:grade(915,-908),transition:4.5,roadBlend:1.4},
  {id:'SupplyStation',bounds:[808,843,-890,-862],outline:stationApron,
   height:ledge,transition:4.75},
  // Follow the arc with overlapping level pads. A single bounding box
  // would carry the transition onto the bend in Nanqiang North Road.
  {id:'Golf',bounds:[571,595,-1117,-1083],height:golf,transition:6},
  {id:'GolfMid',bounds:[577,609,-1142,-1115],height:golf,transition:6},
  {id:'GolfWest',bounds:[590,631,-1174,-1136],height:golf,transition:6},
  {id:'Lakeside',bounds:[907,916,-795,-777],height:ledge,transition:5}
 ]
}
