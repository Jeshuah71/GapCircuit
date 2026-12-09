import type { Bus, Route, SimulationConfig, SimulationState } from "./types";

export function initializeBuses(
  route: Route,
  config: SimulationConfig
): Bus[] {

  const buses: Bus[] = [];

  // TODO 1: Calculate the distance between buses.
  const spacing = route.length / config.busCount

  // TODO 2: Create the buses using a for loop.
  for (let i = 0; i < config.busCount; i++) {
    buses.push({
      id: i + 1,
      position: i * spacing,
      speed: config.busSpeed,
      capacity: config.busCapacity,
      passengers: [],
      status: "moving",
      remainingStopTime: 0
    });
  }

  return buses;

}


export function moveBus(
  bus: Bus,
  routeLength: number,
  timeStep: number
): Bus {

  const distance = bus.speed * timeStep;

  const newPosition = (bus.position + distance) % routeLength;

  return {
    ...bus,
    position: newPosition
  };
}


export function initializeSimulation(
  route: Route,
  config: SimulationConfig
): SimulationState {

  return {
    currentTime: 0,
    route: {
      ...route,
      stops: route.stops.map(stop => ({
        ...stop,
        waitingPassengers: []
      }))
    },
    buses: initializeBuses(route, config),
    config: { ...config },
    totalPassengersGenerated: 0,
    totalPassengersBoarded: 0,
    totalPassengersDelivered: 0,
    totalWaitingTime: 0
  };
}


export function stepSimulation(
  state: SimulationState
): SimulationState {
  const timeStep = Math.min(
    state.config.timeStep,
    state.config.duration - state.currentTime
  );

  if (timeStep <= 0) {
    return state;
  }

  const updatedBuses = state.buses.map(bus =>
    moveBus(bus, state.route.length, timeStep)
  );

  return {
    ...state,
    currentTime: state.currentTime + timeStep,
    buses: updatedBuses
  };
}
