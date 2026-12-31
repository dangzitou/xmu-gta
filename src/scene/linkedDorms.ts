import { Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { GLTFLoader, type GLTFLoaderPlugin, type GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

type Placement = {
  name: string
  mesh: number
  translation?: number[]
  rotation?: number[]
  scale?: number[]
}

const copies = new WeakMap<Object3D, Placement[]>()
const fields = new Set(['name', 'mesh', 'translation', 'rotation', 'scale'])

// This loader serves only XA_DormsNW. Keep one root per linked mesh until
// prepareNorthwest instantiates its primitives. Preserve the ordinary loader
// path if a future export adds hierarchy, animation or per-node metadata.
export function linkedDorms(parser: GLTFParser): GLTFLoaderPlugin {
  const groups = new Map<number, Placement[]>()
  return {
    name: 'XMU_linked_dorms',
    beforeRoot() {
      const { scenes, nodes, skins, animations } = parser.json
      if (scenes?.length !== 1 || skins || animations) return null
      const roots: number[] | undefined = scenes[0].nodes
      if (!roots?.every(id => {
        const n = nodes[id]
        return n.name?.includes('_') && Number.isInteger(n.mesh) && Object.keys(n).every(k => fields.has(k))
      })) return null
      const first = new Map<string, number>()
      scenes[0].nodes = roots.filter(id => {
        const node: Placement = nodes[id]
        // Match only the same type of facade part. Blender numbers linked
        // copies with .001, .002 etc. Keep the original floor per placement.
        const part = node.name.split('_')[1].split('.')[0]
        const key = node.mesh + ':' + part
        const master = first.get(key)
        if (master === undefined) {
          first.set(key, id)
          groups.set(id, [node])
          return true
        }
        groups.get(master)!.push(node)
        return false
      })
      return null
    },
    afterRoot({ scene }) {
      for (const root of scene.children) {
        const id = parser.associations.get(root)?.nodes
        const placements = id === undefined ? undefined : groups.get(id)
        if (placements && placements.length > 1) copies.set(root, placements)
      }
      return null
    },
  }
}

export const dormLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(linkedDorms)

export function dormMatrices(root: Object3D, floor: (key: string) => number) {
  const placements = copies.get(root)
  if (!placements) return
  copies.delete(root)
  const p = new Vector3(), q = new Quaternion(), s = new Vector3()
  return placements.map(n => {
    p.fromArray(n.translation ?? [0, 0, 0])
    p.y += floor(n.name.split('_')[0])
    q.fromArray(n.rotation ?? [0, 0, 0, 1])
    s.fromArray(n.scale ?? [1, 1, 1])
    return new Matrix4().compose(p, q, s)
  })
}
