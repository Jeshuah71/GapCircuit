import type { Passenger, Route, SimulationConfig } from "./types";
import { createRandom } from "./random";

export function generatePassengers(
  route: Route,
  config: SimulationConfig
): Passenger[] {
  const random = createRandom(config.seed);

  const passengers: Passenger[] = [];

  const arrivalProbability = 0.025;

  let passengerId = 1;

  for (let time = 1; time <= config.duration; time++) {
    for (let i = 0; i < route.stops.length; i++) {

      if (random() < arrivalProbability) {

        const offset =
          1 + Math.floor(random() * (route.stops.length - 1));

        const destinationIndex =
          (i + offset) % route.stops.length;

        passengers.push({
          id: passengerId,
          originStopId: route.stops[i].id,
          destinationStopId: route.stops[destinationIndex].id,
          arrivalTime: time
        });

        passengerId++;
      }
    }
  }

  return passengers;
}
