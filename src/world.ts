export * from './scene/engine'
export * from './scene/props'
export * from './scene/site'
import {gate,world} from './scene/engine'
import {streets} from './scene/streets'
import {gateSolids} from './scene/site'
import {transitProps} from './scene/transit_props'
export async function architecture(){
 gateSolids()
 streets()
 transitProps()
 world.add(await gate)
}
