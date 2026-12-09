export type Passenger = {
  id: number;
  originStopId: number;
  destinationStopId: number;
  arrivalTime: number;
}

export type BusStop = {
  id: number;
  name: string;
  position: number;
  waitingPassengers: Passenger[];
}


export type Bus = {
  id: number;
  position: number;
  speed: number;
  capacity: number;
  passengers: Passenger[];
  status: "moving" | "boarding" | "holding";
  remainingStopTime: number;
}


export type Route = {
  id: number;
  name: string;
  length: number;
  stops: BusStop[];

}


export type SimulationConfig = {
  busCount: number;
  busCapacity: number;
  busSpeed: number;
  duration: number;
  timeStep: number;
  seed: number;
  strategy: "baseline" | "optimized";
}


export type SimulationState = {
  currentTime: number;
  route: Route;
  buses: Bus[];
  config: SimulationConfig;
  totalPassengersGenerated: number;
  totalPassengersBoarded: number;
  totalPassengersDelivered: number;
  totalWaitingTime: number;
}
