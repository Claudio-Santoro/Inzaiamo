// Per tests/smoke.spec.ts (ticket 39): nel replay dello schianto anche le altre auto tornano indietro nel tempo con
// quella del giocatore, e a replay finito il loro sync le rimette dove sono davvero.
import * as THREE from 'three/webgpu';
import { createCrashFx, instancedTrack } from '../src/crashfx';

export function replayOthers() {
  const scene = new THREE.Scene(), fx = createCrashFx(scene);
  const car = new THREE.Object3D(), wheels = [0, 1, 2, 3].map(() => new THREE.Object3D());
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicNodeMaterial(), 2);
  fx.addTrack(instancedTrack(im));
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), at = (i: number) => (im.getMatrixAt(i, m), p.setFromMatrixPosition(m).x);
  // un'altra auto avanza di 1 m ogni 1/60 s insieme al giocatore, per 1 s
  for (let f = 0; f <= 60; f++) {
    car.position.set(f * 0.5, 0, 0);
    im.setMatrixAt(0, m.makeTranslation(100 + f, 0, 0));
    fx.recordPose(car, wheels, 1 / 60);
  }
  const live = at(0);
  fx.wreck(car);
  im.setMatrixAt(0, m.makeTranslation(161, 0, 0)); // sync del traffico al frame dopo (la fisica continua)
  fx.applyReplay(1 / 60, car, wheels, true);
  const replayCar = car.position.x, replayOther = at(0);
  fx.applyReplay(1 / 60, car, wheels, false); // fine replay: niente più sovrascritture
  im.setMatrixAt(0, m.makeTranslation(162, 0, 0));
  fx.applyReplay(1 / 60, car, wheels, false);
  return { live, replayCar, replayOther, after: at(0) };
}
