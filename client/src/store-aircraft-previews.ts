import * as THREE from 'three';
import { aircraftDefinitions, aircraftPresentationDimensions } from './aircraft';
import { attachAircraftAsset } from './assets';
import type { StoreItem } from './store-catalog';
import { defaultFirehawkAppearanceId } from '../../shared/cosmetics.mjs';
import { aircraftPresentationScale } from '../../shared/aircraft-presentation-scale.mjs';

type Preview = { scene: THREE.Scene; aircraft: THREE.Group; size: THREE.Vector3 };
type Card = { art: HTMLElement; item: StoreItem; viewport?: HTMLElement };

const defaultPitch = 0.18;
const heroYaw = 0.75;
const clockwiseRadiansPerSecond = 0.22;
const manualRotationPauseMs = 2_000;

function appearanceId(item: StoreItem): string | undefined {
  if (item.kind === 'paint') return item.id;
  return item.aircraftType === 'fighter' ? defaultFirehawkAppearanceId
    : item.aircraftType === 'privateJet' ? 'nightowl-sunset-red' : undefined;
}

export class StoreAircraftPreviews {
  private readonly renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  private readonly previews = new Map<string, Preview>();
  private cards: Card[] = [];
  private detail?: Card & { specs?: HTMLElement | null };
  private pitch = defaultPitch;
  private detailYaw = heroYaw;
  private listingYaw = heroYaw;
  private lastFrameAt?: number;
  private detailResumeAt = 0;
  private drag?: { pointerId: number; x: number; y: number; width: number; height: number };
  private frameId = 0;
  private width = 0;
  private height = 0;

  constructor(private readonly rail: HTMLElement, private readonly grid: HTMLElement) {
    this.setCameraPitch(defaultPitch);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setClearColor(0xffffff, 0);
    this.renderer.autoClear = false;
    this.renderer.domElement.className = 'store-preview-canvas';
    this.rail.prepend(this.renderer.domElement);
    this.grid.addEventListener('scroll', () => this.start(), { passive: true });
    window.addEventListener('resize', () => this.start());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stop();
      else this.start();
    });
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
    this.detail = { art, item, specs: art.parentElement?.querySelector<HTMLElement>('.store-detail-specs') };
    this.detailYaw = heroYaw;
    this.detailResumeAt = 0;
    art.addEventListener('pointerdown', this.onDetailPointerDown);
    art.addEventListener('pointermove', this.onDetailPointerMove);
    art.addEventListener('pointerup', this.onDetailPointerEnd);
    art.addEventListener('pointercancel', this.onDetailPointerEnd);
    art.addEventListener('lostpointercapture', this.onDetailPointerEnd);
    art.prepend(this.renderer.domElement);
    this.setCameraPitch(defaultPitch);
    this.start();
  }

  hideDetail(): void {
    if (!this.detail) return;
    this.stop();
    const { art } = this.detail;
    art.removeEventListener('pointerdown', this.onDetailPointerDown);
    art.removeEventListener('pointermove', this.onDetailPointerMove);
    art.removeEventListener('pointerup', this.onDetailPointerEnd);
    art.removeEventListener('pointercancel', this.onDetailPointerEnd);
    art.removeEventListener('lostpointercapture', this.onDetailPointerEnd);
    if (this.drag && art.hasPointerCapture(this.drag.pointerId)) art.releasePointerCapture(this.drag.pointerId);
    this.drag = undefined;
    this.detail = undefined;
    this.setCameraPitch(defaultPitch);
    if (this.cards.length) this.rail.prepend(this.renderer.domElement);
    else this.renderer.domElement.remove();
    this.start();
  }

  stop(): void {
    cancelAnimationFrame(this.frameId);
    this.frameId = 0;
    this.lastFrameAt = undefined;
  }

  private setCameraPitch(pitch: number): void {
    this.pitch = THREE.MathUtils.clamp(pitch, -Math.PI / 2, Math.PI / 2);
    this.camera.position.set(0, Math.sin(this.pitch) * 30, Math.cos(this.pitch) * 30);
    // Explicit rotation keeps the view stable when looking straight up or down.
    this.camera.rotation.x = -this.pitch;
  }

  private readonly onDetailPointerDown = (event: PointerEvent): void => {
    if (!this.detail || this.drag || event.pointerType === 'mouse' && event.button !== 0) return;
    const { art, specs } = this.detail;
    this.drag = {
      pointerId: event.pointerId, x: event.clientX, y: event.clientY,
      width: Math.max(1, art.clientWidth),
      height: Math.max(1, art.clientHeight - (specs?.offsetHeight ?? 0)),
    };
    art.setPointerCapture(event.pointerId);
  };

  private readonly onDetailPointerMove = (event: PointerEvent): void => {
    if (!this.drag || event.pointerId !== this.drag.pointerId) return;
    this.detailYaw += (event.clientX - this.drag.x) / this.drag.width * Math.PI;
    this.setCameraPitch(this.pitch + (event.clientY - this.drag.y) / this.drag.height * Math.PI);
    this.drag.x = event.clientX;
    this.drag.y = event.clientY;
    this.start();
    event.preventDefault();
  };

  private readonly onDetailPointerEnd = (event: PointerEvent): void => {
    if (event.pointerId !== this.drag?.pointerId) return;
    if (this.detail?.art.hasPointerCapture(event.pointerId)) this.detail.art.releasePointerCapture(event.pointerId);
    this.drag = undefined;
    this.detailResumeAt = performance.now() + manualRotationPauseMs;
  };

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
    const preview = { scene, aircraft, size: new THREE.Box3().setFromObject(aircraft).getSize(new THREE.Vector3()) };
    this.previews.set(item.id, preview);
    void attachAircraftAsset(aircraft, fallback, item.aircraftType, dimensions.length, dimensions.span, model => {
      const yaw = aircraft.rotation.y;
      aircraft.rotation.y = 0;
      aircraft.updateWorldMatrix(true, true);
      const bounds = new THREE.Box3().setFromObject(model);
      bounds.getSize(preview.size);
      aircraft.position.copy(bounds.getCenter(new THREE.Vector3())).multiplyScalar(-1);
      aircraft.rotation.y = yaw;
      this.start();
    });
    return preview;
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
    // Negative Y follows the Hangar's clockwise showcase direction. Dragging
    // owns the detail angle until release and a brief inspection pause.
    if (this.detail) {
      if (!this.drag && now >= this.detailResumeAt) this.detailYaw -= delta * clockwiseRadiansPerSecond;
    } else this.listingYaw -= delta * clockwiseRadiansPerSecond;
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
      // The stats overlay covers the bottom of the expanded preview.
      const viewBottom = this.detail?.specs?.getBoundingClientRect().top ?? rect.bottom;
      const bottom = Math.min(viewBottom, gridRect.bottom, railRect.bottom);
      if (right <= left || bottom <= top) continue;
      const preview = this.getPreview(item);
      const viewHeight = viewBottom - rect.top;
      this.renderer.setViewport(rect.left - railRect.left, railRect.bottom - viewBottom, rect.width, viewHeight);
      this.renderer.setScissor(left - railRect.left, railRect.bottom - bottom, right - left, bottom - top);
      const aspect = rect.width / viewHeight;
      // Frame at the opening angle. Dragging changes the view, never the zoom.
      const aircraftRadius = Math.hypot(preview.size.x, preview.size.z) * 0.5;
      const openingRadius = preview.size.y * 0.5 * Math.cos(defaultPitch) + aircraftRadius * Math.sin(defaultPitch);
      const halfHeight = Math.max(aircraftRadius / aspect, openingRadius) / (this.detail ? .92 : .84);
      this.camera.left = -halfHeight * aspect;
      this.camera.right = halfHeight * aspect;
      this.camera.top = halfHeight;
      this.camera.bottom = -halfHeight;
      this.camera.updateProjectionMatrix();
      preview.aircraft.rotation.y = this.detail ? this.detailYaw : this.listingYaw;
      this.renderer.render(preview.scene, this.camera);
    }
    this.renderer.setScissorTest(false);
    this.start();
  };
}
