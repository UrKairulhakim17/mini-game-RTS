import { Engine, Scene, Vector3, Color3, ArcRotateCamera, HemisphericLight, MeshBuilder, StandardMaterial, Animation, PointerEventTypes, PickingInfo } from "@babylonjs/core";
import { AdvancedDynamicTexture, Rectangle, Control } from "@babylonjs/gui";
import { MapData, maps } from "./maps";

// Extend Mesh to include health property for units
declare module "@babylonjs/core/Meshes/mesh" {
    interface Mesh {
        health: number;
        unitQueue?: string[]; // Add unitQueue property
    }
}

interface GameState {
    scene: Scene;
    ground: BABYLON.Mesh; // Add ground to GameState
    wood: number;
    stone: number;
    units: BABYLON.Mesh[];
    selectedUnit: BABYLON.Mesh | null;
    barracks: BABYLON.Mesh;
    buildMode: boolean;
    previewBarracks: BABYLON.Mesh | null;
    attackInterval: number | null;
    // Add other game state properties as needed
}

const canvas = document.getElementById("renderCanvas") as HTMLCanvasElement;
const engine = new Engine(canvas, true);
const advancedTexture = AdvancedDynamicTexture.CreateFullscreenUI("UI");

const createScene = function (mapData: MapData): GameState {
    const scene = new Scene(engine);
    
    // GameState object to be returned
    const gameState: GameState = {
        scene: scene,
        ground: ground, // Initialize ground here
        wood: 200, // Initial wood
        stone: 200, // Initial stone
        units: [],
        selectedUnit: null,
        barracks: {} as BABYLON.Mesh, // Temporary placeholder
        buildMode: false,
        previewBarracks: null,
        attackInterval: null,
    };
    const camera = new ArcRotateCamera("camera", -Math.PI / 2, Math.PI / 2.5, 50, Vector3.Zero(), gameState.scene);
    camera.attachControl(canvas, true);

    // Create a light
    const light = new HemisphericLight("light", new Vector3(0, 1, 0), gameState.scene);
    light.intensity = 0.7;

    // Create a ground plane
    const ground = MeshBuilder.CreateGround("ground", {width: 50, height: 50}, gameState.scene);

    // Materials
    const unitMaterial = new StandardMaterial("unitMaterial", scene);
    unitMaterial.diffuseColor = new Color3(1, 0, 0); // Red

    const selectedMaterial = new StandardMaterial("selectedMaterial", scene);
    selectedMaterial.diffuseColor = new Color3(0, 1, 0); // Green

    // Units
    const units: BABYLON.Mesh[] = [];
    let selectedUnit: BABYLON.Mesh | null = null;

    function createUnit(position: Vector3): BABYLON.Mesh {
        const unit = MeshBuilder.CreateBox("unit" + units.length, {size: 1}, scene);
        unit.position = position;
        unit.material = unitMaterial;
        unit.health = 100; // Add health property
        units.push(unit);

        const healthBar = new Rectangle("healthBar" + units.length);
        healthBar.width = "50px";
        healthBar.height = "5px";
        healthBar.background = "red";
        healthBar.linkWithMesh(unit);
        healthBar.linkOffsetY = -10;
        
        advancedTexture.addControl(healthBar);
        (unit as any).healthBar = healthBar; // Store healthBar reference with unit

        return unit;
    }

    // Create initial units based on mapData
    mapData.initialUnits.forEach(unitData => {
        createUnit(unitData.position);
    });

    // Buildings
    const barracks = MeshBuilder.CreateBox("barracks", {width: 4, height: 4, depth: 4}, scene);
    barracks.position = mapData.barracksPosition;
    const barracksMaterial = new StandardMaterial("barracksMaterial", scene);
    barracksMaterial.diffuseColor = new Color3(0.5, 0.5, 1); // Blue
    barracks.material = barracksMaterial;
    barracks.unitQueue = []; // Initialize unit queue for barracks

    // Unit cost
    const soldierCost = { wood: 20 };
    const soldierSpawnTime = 5000; // 5 seconds

    // Barracks spawning logic
    setInterval(() => {
        if (barracks.unitQueue && barracks.unitQueue.length > 0) {
            const unitType = barracks.unitQueue.shift(); // Get the first unit in queue
            if (unitType === "soldier") {
                createUnit(gameState.barracks.position.add(new Vector3(3, 0.5, 3))); // Spawn unit near barracks
                console.log("Soldier spawned!");
            }
        }
    }, soldierSpawnTime);

    // Resources
    let wood: number = 200;
    let stone: number = 200;
    const woodMaterial = new StandardMaterial("woodMaterial", scene);
    woodMaterial.diffuseColor = new Color3(0.2, 0.8, 0.2); // Dark Green
    const stoneMaterial = new StandardMaterial("stoneMaterial", scene);
    stoneMaterial.diffuseColor = new Color3(0.5, 0.5, 0.5); // Grey

    const resourceNodes: BABYLON.Mesh[] = [];
    function createResourceNode(position: Vector3, type: string, material: StandardMaterial): void {
        const node = MeshBuilder.CreateBox(type, {size: 2}, scene);
        node.position = position;
        node.material = material;
        node.metadata = { type: type };
        resourceNodes.push(node);
    }

    // Create resource nodes based on mapData
    mapData.resourceNodes.forEach(nodeData => {
        if (nodeData.type === "wood") {
            createResourceNode(nodeData.position, nodeData.type, woodMaterial);
        } else if (nodeData.type === "stone") {
            createResourceNode(nodeData.position, nodeData.type, stoneMaterial);
        }
    });

    // Build mode
    let buildMode: boolean = false;
    let previewBarracks: BABYLON.Mesh | null = null;

    // Combat
    let attackInterval: number | null = null; // Use number for setInterval ID

    // Selection and movement
    scene.onPointerObservable.add((pointerInfo) => {
        switch (pointerInfo.type) {
            case PointerEventTypes.POINTERDOWN:
                const pickResult: PickingInfo | null = scene.pick(scene.pointerX, scene.pointerY);
                if (pickResult?.hit) {
                    const clickedMesh: BABYLON.AbstractMesh | undefined = pickResult.pickedMesh;

                    if (pointerInfo.event.button === 2 && selectedUnit && clickedMesh && units.includes(clickedMesh as BABYLON.Mesh)) {
                        const targetUnit = clickedMesh as BABYLON.Mesh;
                        
                        // Move to target
                        const moveAnimation = new Animation(
                            "move", "position", 60, 
                            Animation.ANIMATIONTYPE_VECTOR3, 
                            Animation.ANIMATIONLOOPMODE_CONSTANT
                        );
                        const keys = [];
                        keys.push({ frame: 0, value: selectedUnit.position });
                        keys.push({ frame: 60, value: targetUnit.position }); // Move directly to target for simplicity
                        moveAnimation.setKeys(keys);
                        selectedUnit.animations = [moveAnimation];

                        scene.beginAnimation(selectedUnit, 0, 60, false, 1, () => {
                            // Attack target
                            if (attackInterval !== null) {
                                clearInterval(attackInterval);
                            }
                            attackInterval = window.setInterval(() => {
                                targetUnit.health -= 10;
                                (targetUnit as any).healthBar.width = (targetUnit.health / 100) * 50 + "px";

                                if (targetUnit.health <= 0) {
                                    (targetUnit as any).healthBar.dispose(); // Dispose health bar GUI control
                                    targetUnit.dispose();
                                    if (attackInterval !== null) {
                                        clearInterval(attackInterval);
                                    }
                                    // Remove from units array
                                    const index = units.indexOf(targetUnit);
                                    if (index > -1) {
                                        units.splice(index, 1);
                                    }
                                }
                            }, 1000);
                        });

                    } else if (buildMode && clickedMesh === ground) {
                        if (wood >= 50 && stone >= 25) {
                            wood -= 50;
                            stone -= 25;
                            updateResourceUI();
                            const newBarracks = barracks.clone("barracks" + Math.random());
                            newBarracks.position = previewBarracks!.position.clone();
                            buildMode = false;
                            previewBarracks!.dispose();
                            previewBarracks = null;
                        }
                    } else {
                        // Deselect unit
                        if (selectedUnit && clickedMesh !== selectedUnit) {
                            selectedUnit.material = unitMaterial;
                            selectedUnit = null;
                        }

                        // Unit selection
                        if (clickedMesh && units.includes(clickedMesh as BABYLON.Mesh)) {
                            selectedUnit = clickedMesh as BABYLON.Mesh;
                            selectedUnit.material = selectedMaterial;
                        }
                        // Resource node click
                        else if (clickedMesh && resourceNodes.includes(clickedMesh as BABYLON.Mesh) && selectedUnit) {
                            const targetNode = clickedMesh as BABYLON.Mesh;
                            const targetPosition: Vector3 = targetNode.position;
                            
                            const moveAnimation = new Animation(
                                "move", "position", 60, 
                                Animation.ANIMATIONTYPE_VECTOR3, 
                                Animation.ANIMATIONLOOPMODE_CONSTANT
                            );

                            const keys = [];
                            keys.push({ frame: 0, value: selectedUnit.position });
                            keys.push({ frame: 120, value: targetPosition });
                            moveAnimation.setKeys(keys);

                            selectedUnit.animations = [moveAnimation];
                            scene.beginAnimation(selectedUnit, 0, 120, false, 1, () => {
                                // Gather for 2 seconds
                                setTimeout(() => {
                                    const barracksPosition: Vector3 = scene.getMeshByName("barracks")!.position;
                                    const returnAnimation = new Animation(
                                        "return", "position", 60,
                                        Animation.ANIMATIONTYPE_VECTOR3,
                                        Animation.ANIMATIONLOOPMODE_CONSTANT
                                    );

                                    const returnKeys = [];
                                    returnKeys.push({ frame: 0, value: selectedUnit!.position });
                                    returnKeys.push({ frame: 120, value: barracksPosition });
                                    returnAnimation.setKeys(returnKeys);

                                    selectedUnit!.animations = [returnAnimation];
                                    scene.beginAnimation(selectedUnit!, 0, 120, false, 1, () => {
                                        if (targetNode.metadata.type === "wood") {
                                            wood += 10;
                                        } else if (targetNode.metadata.type === "stone") {
                                            stone += 10;
                                        }
                                        updateResourceUI();
                                    });
                                }, 2000);
                            });
                        }
                        // Ground click for movement
                        else if (clickedMesh === ground && selectedUnit) {
                            const targetPosition: Vector3 = pickResult.pickedPoint!;
                            targetPosition.y = 0.5;

                            const frameRate = 60;
                            const speed = 5;
                            const distance = Vector3.Distance(selectedUnit.position, targetPosition);
                            const duration = distance / speed;
                            const totalFrames = frameRate * duration;
                            
                            const animation = new Animation(
                                "move", "position", frameRate, 
                                Animation.ANIMATIONTYPE_VECTOR3, 
                                Animation.ANIMATIONLOOPMODE_CONSTANT
                            );

                            const keys = [];
                            keys.push({ frame: 0, value: selectedUnit.position });
                            keys.push({ frame: totalFrames, value: targetPosition });
                            animation.setKeys(keys);
                            
                            selectedUnit.animations = [];
                            selectedUnit.animations.push(animation);
                            scene.beginAnimation(selectedUnit, 0, Math.round(totalFrames), false);
                        }
                    }
                }
                break;
            case PointerEventTypes.POINTERMOVE:
                if (buildMode && previewBarracks) {
                    const pickResult: PickingInfo | null = scene.pick(scene.pointerX, scene.pointerY, (mesh) => mesh === ground);
                    if (pickResult?.hit) {
                        previewBarracks.position = pickResult.pickedPoint!;
                        previewBarracks.position.y = 2;
                    }
                }
                break;
        }
    });

    // UI
    function updateResourceUI(): void {
        document.querySelector("#resources span:nth-child(1)")!.textContent = "Wood: " + wood;
        document.querySelector("#resources span:nth-child(2)")!.textContent = "Stone: " + stone;
    }
    updateResourceUI();

window.addEventListener("resize", function () {
    engine.resize();
});

// Game State Management
let currentScene: Scene | null = null;
let currentGameState: "mainMenu" | "mapSelection" | "inGame" = "mainMenu";

const mainMenuDiv = document.getElementById("mainMenu") as HTMLDivElement;
const mapSelectionDiv = document.getElementById("mapSelection") as HTMLDivElement;
const inGameUIDiv = document.getElementById("ui") as HTMLDivElement;
const mapListDiv = document.getElementById("mapList") as HTMLDivElement;

const startGameBtn = document.getElementById("startGameBtn") as HTMLButtonElement;
const selectMapMenuBtn = document.getElementById("selectMapMenuBtn") as HTMLButtonElement;
const backToMainMenuBtn = document.getElementById("backToMainMenuBtn") as HTMLButtonElement;

const optionsBtn = document.getElementById("optionsBtn") as HTMLButtonElement;
const pauseMenuDiv = document.getElementById("pauseMenu") as HTMLDivElement;
const resumeGameBtn = document.getElementById("resumeGameBtn") as HTMLButtonElement;
const pauseToSelectMapBtn = document.getElementById("pauseToSelectMapBtn") as HTMLButtonElement;
const pauseToMainMenuBtn = document.getElementById("pauseToMainMenuBtn") as HTMLButtonElement;

let isPaused: boolean = false;

function showUI(element: HTMLElement) {
    element.style.display = "flex";
}

function hideUI(element: HTMLElement) {
    element.style.display = "none";
}

function updateGameState(newState: "mainMenu" | "mapSelection" | "inGame" | "paused") {
    currentGameState = newState;

    hideUI(mainMenuDiv);
    hideUI(mapSelectionDiv);
    hideUI(inGameUIDiv);
    hideUI(pauseMenuDiv);

    switch (currentGameState) {
        case "mainMenu":
            showUI(mainMenuDiv);
            break;
        case "mapSelection":
            showUI(mapSelectionDiv);
            break;
        case "inGame":
            showUI(inGameUIDiv);
            if (isPaused) {
                togglePause(); // Unpause if game starts while paused
            }
            break;
        case "paused":
            showUI(pauseMenuDiv);
            break;
    }
}

function loadMap(mapData: MapData) {
    if (currentScene) {
        currentScene.dispose(); // Dispose of the old scene if it exists
    }
    currentScene = createScene(mapData);
    if (isPaused) { // Ensure render loop is running if coming from paused state
        togglePause();
    } else {
        engine.runRenderLoop(function () {
            currentScene?.render();
        });
    }
    updateGameState("inGame");
}

function populateMapList() {
    mapListDiv.innerHTML = ""; // Clear previous list
    maps.forEach(map => {
        const button = document.createElement("button");
        button.textContent = map.name;
        button.addEventListener("click", () => {
            loadMap(map);
        });
        mapListDiv.appendChild(button);
    });
}

// Event Listeners and Initial State (moved to DOMContentLoaded)
document.addEventListener("DOMContentLoaded", function () {
    // Game UI elements
    const createUnitBtn = document.getElementById("createUnitBtn");
    const buildBarracksBtn = document.getElementById("buildBarracksBtn");

    // Event Listeners for main menu and map selection
    startGameBtn.addEventListener("click", () => loadMap(maps[0])); // Start with default map
    selectMapMenuBtn.addEventListener("click", () => {
        populateMapList();
        updateGameState("mapSelection");
    });
    backToMainMenuBtn.addEventListener("click", () => updateGameState("mainMenu"));

    // Event Listeners for in-game UI
    if (createUnitBtn) {
        createUnitBtn.addEventListener("click", function () {
            // Need to access wood, barracks, soldierCost from currentScene scope
            // This part will require further refactoring to pass scene or make resources global
            console.log("Create Unit button clicked - needs scene/resource context");
        });
    }

    if (buildBarracksBtn) {
        buildBarracksBtn.addEventListener("click", function () {
            // Need to access wood, stone, previewBarracks from currentScene scope
            // This part will require further refactoring
            console.log("Build Barracks button clicked - needs scene/resource context");
        });
    }

    // Event Listeners for pause menu
    optionsBtn.addEventListener("click", togglePause);
    resumeGameBtn.addEventListener("click", togglePause);
    pauseToSelectMapBtn.addEventListener("click", () => {
        togglePause(); // Unpause
        populateMapList();
        updateGameState("mapSelection");
    });
    pauseToMainMenuBtn.addEventListener("click", () => {
        togglePause(); // Unpause
        updateGameState("mainMenu");
    });

    window.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && currentGameState === "inGame") {
            togglePause();
        }
    });

    // Initial state
    updateGameState("mainMenu");
});

function togglePause() {
    isPaused = !isPaused;
    if (isPaused) {
        engine.stopRenderLoop();
        showUI(pauseMenuDiv);
        hideUI(inGameUIDiv);
    } else {
        engine.runRenderLoop(function () {
            currentScene?.render();
        });
        hideUI(pauseMenuDiv);
        showUI(inGameUIDiv);
    }
}