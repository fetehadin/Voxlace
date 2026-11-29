import { createContext } from 'react'

/** The address of the page behind the floating Profile window: closing it goes back there. */
export const BehindProfile = createContext<string>('/')
