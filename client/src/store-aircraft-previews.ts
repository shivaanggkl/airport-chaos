import * as THREE from 'three';
import { ownRenderer } from './renderer-lifetime';
import { aircraftDefinitions, aircraftPresentationDimensions } from './aircraft';
import { attachAircraftAsset } from './assets';
import { createDetailShadow, measureDetailOrbit } from './aircraft-detail-frame';
import { AircraftDetailView } from './aircraft-detail-view';
import type { StoreItem } from './store-catalog';
import { defaultFirehawkAppearanceId } from '../../shared/cosmetics.mjs';
import { aircraftPresentationScale } from '../../shared/aircraft-presentation-scale.mjs';

type Preview = {
  scene: THREE.Scene; aircraft: THREE.Group; size: THREE.Vector3; model?: THREE.Group;
  detail?: { orbit: ReturnType<typeof measureDetailOrbit>; shadow: THREE.Mesh };
};
type Card = { art: HTMLElement; item: StoreItem; viewport?: HTMLElement };

const defaultPitch = 0.18;
const heroYaw = 0.75;
const clockwiseRadiansPerSecond = 0.22;

function appearanceId(item: StoreItem): string | undefined {
  if (item.kind === 'paint') return item.id;
  return item.aircraftType === 'fighter' ? defaultFirehawkAppearanceId
    : item.aircraftType === 'privateJet' ? 'nightowl-sunset-red' : undefined;
}

export class StoreAircraftPreviews {
  private readonly renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  private readonly lifetime = new AbortController();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  private readonly previews = new Map<string, Preview>();
  private cards: Card[] = [];
  private detail?: Card & { view: AircraftDetailView };
  private listingYaw = heroYaw;
  private lastFrameAt?: number;
  private frameId = 0;
  private width = 0;
  private height = 0;

  constructor(private readonly rail: HTMLElement, private readonly grid: HTMLElement) {
    const { signal } = this.lifetime;
    signal.addEventListener('abort', ownRenderer(this.renderer), { once: true });
    this.camera.position.set(0, Math.sin(defaultPitch) * 30, Math.cos(defaultPitch) * 30);
    this.camera.rotation.x = -defaultPitch;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setClearColor(0xffffff, 0);
    this.renderer.autoClear = false;
    this.renderer.domElement.className = 'store-preview-canvas';
    this.rail.prepend(this.renderer.domElement);
    this.grid.addEventListener('scroll', () => this.start(), { passive: true, signal });
    window.addEventListener('resize', () => this.start(), { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stop();
      else this.start();
    }, { signal });
  }

  setCards(cards: ReadonlyArray<{ art: HTMLElement; item: StoreItem }>): void {
    this.cards = cards.map(card => ({ ...card, viewport: card.art.querySelector<HTMLElement>('.store-aircraft-stage') ?? card.art }));
    if (!cards.length && !this.detail) {
      this.stop();
      this.renderer.setScissorTest(false);
      this.renderer.clear();
      this.renderer.domElement.remove();
      return;
    }
    if (!this.detail && !this.renderer.domElement.isConnected) this.rail.prepend(this.renderer.domElement);
    this.start();
  }

  showDetail(art: HTMLElement, item: StoreItem): void {
    this.detail?.view.dispose();
    this.detail = { art, item, view: new AircraftDetailView(art, item.aircraftType) };
    art.prepend(this.renderer.domElement);
    this.start();
  }

  hideDetail(): void {
    if (!this.detail) return;
    this.stop();
    this.detail.view.dispose();
    this.detail = undefined;
    if (this.cards.length) this.rail.prepend(this.renderer.domElement);
    else this.renderer.domElement.remove();
    this.start();
  }

  stop(): void {
    cancelAnimationFrame(this.frameId);
    this.frameId = 0;
    this.lastFrameAt = undefined;
  }

  dispose(): void {
    this.stop();
    this.detail?.view.dispose();
    this.detail = undefined;
    this.cards = [];
    this.previews.clear();
    this.renderer.domElement.remove();
    // Retire this context without disposing model assets shared with flight.
    this.lifetime.abort();
  }

  private getPreview(item: StoreItem): Preview {
    const cached = this.previews.get(item.id);
    if (cached) return cached;
    const definition = aircraftDefinitions[item.aircraftType];
    const dimensions = aircraftPresentationDimensions[item.aircraftType];
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x334c70, 1.25));
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(-7, 9, 8);
    const rim = new THREE.DirectionalLight(0x8bcaff, 0.9);
    rim.position.set(7, 3, -6);
    scene.add(key, rim);
    const aircraft = new THREE.Group();
    const fallback = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(definition.bodyRadius, definition.bodyRadius, definition.bodyLength, 12),
      new THREE.MeshStandardMaterial({ color: item.colors[0] }),
    );
    body.rotation.x = Math.PI / 2;
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(definition.wingSpan, 0.12, definition.bodyLength * 0.23),
      new THREE.MeshStandardMaterial({ color: item.colors[1] }),
    );
    fallback.add(body, wing);
    fallback.scale.setScalar(aircraftPresentationScale[item.aircraftType]);
    aircraft.add(fallback);
    const appearance = appearanceId(item);
    aircraft.userData.equippedCosmetics = appearance ? { [`livery:${item.aircraftType}`]: appearance } : {};
    scene.add(aircraft);
    const preview: Preview = { scene, aircraft, size: new THREE.Box3().setFromObject(aircraft).getSize(new THREE.Vector3()) };
    this.previews.set(item.id, preview);
    void attachAircraftAsset(aircraft, fallback, item.aircraftType, dimensions.length, dimensions.span, model => {
      if (this.lifetime.signal.aborted) return;
      const yaw = aircraft.rotation.y;
      aircraft.rotation.y = 0;
      aircraft.updateWorldMatrix(true, true);
      const bounds = new THREE.Box3().setFromObject(model);
      bounds.getSize(preview.size);
      preview.model = model;
      aircraft.position.copy(bounds.getCenter(new THREE.Vector3())).multiplyScalar(-1);
      aircraft.rotation.y = yaw;
      this.start();
    });
    return preview;
  }

  private prepareDetail(preview: Preview, item: StoreItem): void {
    // Measure only when inspected. Move the offset inside the yaw pivot so
    // the centered model stays still as it turns.
    const { aircraft, model } = preview;
    if (!model) return;
    aircraft.rotation.y = 0;
    aircraft.position.set(0, 0, 0);
    const orbit = measureDetailOrbit(model);
    model.position.sub(orbit.center);
    const shadow = createDetailShadow(item.aircraftType, orbit);
    aircraft.add(shadow);
    preview.detail = { orbit, shadow };
  }

  private start(): void {
    const host = this.detail?.art ?? this.rail;
    if (this.frameId || (!this.detail && !this.cards.length) || document.hidden || !host.getClientRects().length) return;
    this.frameId = requestAnimationFrame(this.draw);
  }

  private readonly draw = (now: number): void => {
    this.frameId = 0;
    const host = this.detail?.art ?? this.rail;
    if (document.hidden || !host.getClientRects().length) { this.stop(); return; }
    const delta = this.lastFrameAt === undefined ? 0 : Math.min(0.05, Math.max(0, now - this.lastFrameAt) / 1_000);
    this.lastFrameAt = now;
    if (!this.detail) this.listingYaw -= delta * clockwiseRadiansPerSecond;
    const railRect = host.getBoundingClientRect();
    const gridRect = this.detail ? railRect : this.grid.getBoundingClientRect();
    const width = Math.round(railRect.width);
    const height = Math.round(railRect.height);
    if (width < 1 || height < 1) return;
    if (width !== this.width || height !== this.height) {
      this.width = width; this.height = height;
      this.renderer.setSize(width, height, false);
    }
    this.renderer.setScissorTest(false);
    this.renderer.clear();
    this.renderer.setScissorTest(true);
    for (const { art, item, viewport } of this.detail ? [this.detail] : this.cards) {
      const rect = this.detail ? railRect : (viewport ?? art).getBoundingClientRect();
      const left = Math.max(rect.left, gridRect.left, railRect.left);
      const right = Math.min(rect.right, gridRect.right, railRect.right);
      const top = Math.max(rect.top, gridRect.top, railRect.top);
      const bottom = Math.min(rect.bottom, gridRect.bottom, railRect.bottom);
      if (right <= left || bottom <= top) continue;
      const preview = this.getPreview(item);
      this.renderer.setViewport(rect.left - railRect.left, railRect.bottom - rect.bottom, rect.width, rect.height);
      this.renderer.setScissor(left - railRect.left, railRect.bottom - bottom, right - left, bottom - top);
      const aspect = rect.width / rect.height;
      if (this.detail && !preview.detail) this.prepareDetail(preview, item);
      if (preview.detail) preview.detail.shadow.visible = !!this.detail;
      if (this.detail) {
        const view = this.detail.view;
        const orbit = preview.detail?.orbit;
        view.frame(orbit?.radius ?? preview.size.length() / 2, aspect, orbit?.profile);
        preview.aircraft.rotation.y = 0;
        this.renderer.render(preview.scene, view.camera);
        continue;
      }
      const aircraftRadius = Math.hypot(preview.size.x, preview.size.z) * 0.5;
      const openingRadius = preview.size.y * 0.5 * Math.cos(defaultPitch) + aircraftRadius * Math.sin(defaultPitch);
      const halfHeight = Math.max(aircraftRadius / aspect, openingRadius) / .84;
      this.camera.left = -halfHeight * aspect;
      this.camera.right = halfHeight * aspect;
      this.camera.top = halfHeight;
      this.camera.bottom = -halfHeight;
      this.camera.updateProjectionMatrix();
      preview.aircraft.rotation.y = this.listingYaw;
      this.renderer.render(preview.scene, this.camera);
    }
    this.renderer.setScissorTest(false);
    this.start();
  };
}
