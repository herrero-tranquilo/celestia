export interface GeoCoords {
  lat: number;
  lon: number;
}

export interface VisibleSat {
  index: number;
  elevationDeg: number;
}

export interface FrameData {
  visibleSats:  VisibleSat[];
  distancesKm:  number[];
  satCount:     number;
  satHex:       string[];
  trueGeo:      GeoCoords | null; // 인공위성 없는 행성에서는 null
  estGeo:       GeoCoords | null;
  errorKm:      number | null;
  utcStr:       string;
  timeScale:    number;
}

export interface SimCallbacks {
  getNoise:      () => number;
  getTimeScale:  () => number;
  getAutoTarget: () => boolean;
  onFrameData:   (data: FrameData) => void;
  onTargetSet:   () => void;
}

export interface SimHandle {
  dispose:      () => void;
  setGeoTarget: (lat: number, lon: number) => void;
  setSimDate:   (date: Date) => void;
  switchPlanet: (planet: import('@/entities/planet').PlanetConfig) => void;
}
