import R from '@dimforge/rapier3d-compat'
import type { Obj } from './game'
export const ready = R.init()
export const movable = (key: string) => ['die', 'die2', 'token'].includes(key)
// Simulate short throws once on the authority. Everyone samples the same trajectory.
export function simulate(key: string, objects: Record<string, Obj>, dx: number, dz: number) {
  const world = new R.World({ x: 0, y: -18, z: 0 }),
    o = objects[key],
    chip = key === 'token'
  const speed = Math.min(8, Math.hypot(dx, dz)),
    factor = speed / Math.max(1, Math.hypot(dx, dz))
  const body = world.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation(o.x, 0.8, o.z)
      .setLinearDamping(0.82)
      .setAngularDamping(1.6)
      .setCcdEnabled(true),
  )
  world.createCollider(
    (chip ? R.ColliderDesc.cylinder(0.05, 0.285) : R.ColliderDesc.cuboid(0.245, 0.245, 0.245))
      .setFriction(0.78)
      .setRestitution(0.32),
    body,
  )
  world.createCollider(R.ColliderDesc.cylinder(0.14, 5.24).setTranslation(0, -0.14, 0).setFriction(0.98))
  for (const [k, obj] of Object.entries(objects)) {
    if (k === key || obj.owner || k === 'card') continue
    const box = k.startsWith('p')
      ? R.ColliderDesc.cuboid(0.565, 0.125, 0.73)
      : k === 'token'
        ? R.ColliderDesc.cylinder(0.05, 0.285)
        : R.ColliderDesc.cuboid(0.245, 0.245, 0.245)
    world.createCollider(
      box.setTranslation(obj.x, k.startsWith('p') ? 0.125 : k === 'token' ? 0.05 : 0.245, obj.z),
    )
  }
  if (!objects.p0)
    world.createCollider(R.ColliderDesc.cuboid(0.8, 0.185, 1.1).setTranslation(-2.72, 0.185, 0))
  body.setLinvel({ x: dx * factor, y: 1 + speed * 0.35, z: dz * factor }, true)
  body.setAngvel({ x: chip ? 0 : 6 + speed * 1.4, y: 9, z: chip ? 0 : 5 + Math.random() * 13 }, true)
  const path: Obj[] = []
  for (let i = 0; i < 210; i++) {
    world.step()
    const { x, y, z } = body.translation(),
      q = body.rotation()
    if (y < -0.25 || Math.hypot(x, z) > 5.25) {
      path.push({
        x: key === 'token' ? -3.7 : key === 'die' ? 3.45 : 3.95,
        z: key === 'die' ? -0.45 : 0,
        r: 0,
      })
      break
    }
    path.push({ x, y, z, r: 0, q: [q.x, q.y, q.z, q.w] })
    if (i > 60 && body.isSleeping()) break
  }
  world.free()
  return path
}
