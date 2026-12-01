export interface BeijingWorkplaceQuickPick {
  id: string;
  name: string;
  lng: number;
  lat: number;
}

/** GCJ-02 坐标快选（近似商圈中心，入库前仍由 001 Zod 校验边界）。 */
export const BEIJING_WORKPLACES: BeijingWorkplaceQuickPick[] = [
  { id: "wangjing", name: "望京 SOHO", lng: 116.47, lat: 39.996 },
  { id: "guomao", name: "国贸 CBD", lng: 116.461, lat: 39.909 },
  { id: "jiuxianqiao", name: "酒仙桥/将台", lng: 116.492, lat: 39.974 },
  { id: "jinrongjie", name: "金融街", lng: 116.357, lat: 39.915 },
  { id: "shangdi", name: "中关村/上地", lng: 116.307, lat: 40.033 },
  { id: "lize", name: "丽泽", lng: 116.322, lat: 39.865 },
  { id: "yizhuang", name: "亦庄", lng: 116.506, lat: 39.795 },
  { id: "tongzhou", name: "通州运河", lng: 116.663, lat: 39.909 },
];
