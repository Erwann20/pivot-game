// DOM layer that receives the labels anchored to the scene (a fixed target keeps drei's Html from remounting).
import { createContext } from 'react';

export const LabelsCtx = createContext<React.RefObject<HTMLDivElement | null>>(null!);
