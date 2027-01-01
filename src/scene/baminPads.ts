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
