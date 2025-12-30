export interface MapData {
    name: string;
    initialUnits: { position: BABYLON.Vector3 }[];
    barracksPosition: BABYLON.Vector3;
    resourceNodes: { position: BABYLON.Vector3; type: string }[];
}

export const maps: MapData[] = [
    {
        name: "Small Valley",
        initialUnits: [
            { position: new BABYLON.Vector3(5, 0.5, 5) },
            { position: new BABYLON.Vector3(-5, 0.5, -5) }
        ],
        barracksPosition: new BABYLON.Vector3(10, 2, 10),
        resourceNodes: [
            { position: new BABYLON.Vector3(-15, 1, -15), type: "wood" },
            { position: new BABYLON.Vector3(-18, 1, -12), type: "wood" },
            { position: new BABYLON.Vector3(15, 1, -15), type: "stone" }
        ]
    },
    {
        name: "Forest Haven",
        initialUnits: [
            { position: new BABYLON.Vector3(0, 0.5, 0) },
            { position: new BABYLON.Vector3(3, 0.5, 3) }
        ],
        barracksPosition: new BABYLON.Vector3(20, 2, 20),
        resourceNodes: [
            { position: new BABYLON.Vector3(-10, 1, -10), type: "wood" },
            { position: new BABYLON.Vector3(-12, 1, -8), type: "wood" },
            { position: new BABYLON.Vector3(-8, 1, -15), type: "wood" },
            { position: new BABYLON.Vector3(10, 1, -10), type: "stone" },
            { position: new BABYLON.Vector3(8, 1, -12), type: "stone" }
        ]
    }
];
