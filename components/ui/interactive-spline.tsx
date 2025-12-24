'use client'

import { Suspense, lazy, useEffect, useRef } from 'react'
import type { Application } from '@splinetool/runtime'

const Spline = lazy(() => import('@splinetool/react-spline'))

interface InteractiveSplineProps {
  scene: string
  className?: string
  faceX?: number // -1 (left) to 1 (right)
  faceY?: number // -1 (top) to 1 (bottom)
  onLoad?: (spline: Application) => void
  isPersonNear?: boolean // true when person is close (for face mimicking)
  personDetected?: boolean // true when any person is detected (for arm wave)
}

export function InteractiveSpline({
  scene,
  className,
  faceX = 0,
  faceY = 0,
  onLoad,
  isPersonNear = false,
  personDetected = false
}: InteractiveSplineProps) {
  const splineRef = useRef<Application | null>(null)
  const animationFrameRef = useRef<number>()
  const idleAnimationRef = useRef<number>()

  // Smooth interpolation for camera/robot rotation
  const currentRotationRef = useRef({ x: 0, y: 0 })
  const targetRotationRef = useRef({ x: 0, y: 0 })

  // Store reference to head object
  const headRef = useRef<ReturnType<Application['findObjectByName']>>(null)

  // Handle Spline load
  const handleLoad = (spline: Application) => {
    splineRef.current = spline
    if (onLoad) onLoad(spline)

    // Disable mouse interaction so only face tracking controls the scene
    spline.setZoom(1)

    // Log all available objects to find the correct head object
    const allObjects = spline.getAllObjects?.()
    console.log('Spline scene loaded!')
    console.log('Available objects:', allObjects?.map((o: { name: string }) => o.name))

    // Find the head object specifically - try common naming conventions
    const headNames = ['Head', 'head', 'HEAD', 'Head_1', 'head_ctrl', 'Top part', 'Robot Head']
    for (const name of headNames) {
      const obj = spline.findObjectByName(name)
      if (obj) {
        console.log('Found head object:', name)
        headRef.current = obj
        break
      }
    }

    if (!headRef.current) {
      console.log('Head object not found. Available objects:', allObjects?.map((o: { name: string }) => o.name))
    }
  }

  // Smooth animation loop for HEAD ONLY - body stays still
  useEffect(() => {
    if (!splineRef.current) return

    // Try to find head if not already found
    if (!headRef.current) {
      const headNames = ['Head', 'head', 'HEAD', 'Head_1', 'head_ctrl', 'Top part', 'Robot Head']
      for (const name of headNames) {
        const obj = splineRef.current.findObjectByName(name)
        if (obj) {
          headRef.current = obj
          console.log('Head found in animation loop:', name)
          break
        }
      }
    }

    // Update target rotation based on person detection
    if (personDetected) {
      // Set target based on face position - HEAD ONLY
      targetRotationRef.current = {
        x: faceY * 0.5,  // Up/down head tilt
        y: faceX * 0.8   // Left/right head turn
      }

      // Stop idle animation when person detected
      if (idleAnimationRef.current) {
        cancelAnimationFrame(idleAnimationRef.current)
        idleAnimationRef.current = undefined
      }
    } else {
      // Start idle animation when no person detected
      if (!idleAnimationRef.current) {
        const startIdleAnimation = () => {
          const time = Date.now() / 3000 // Slow idle motion

          // Gentle idle "looking around" motion - HEAD ONLY
          targetRotationRef.current = {
            x: Math.sin(time * 0.7) * 0.1,
            y: Math.sin(time * 0.5) * 0.2
          }

          idleAnimationRef.current = requestAnimationFrame(startIdleAnimation)
        }
        startIdleAnimation()
      }
    }

    // Smooth interpolation animation loop - HEAD ONLY
    const smoothUpdate = () => {
      try {
        // Lerp (linear interpolation) for smooth movement
        const lerp = (start: number, end: number, factor: number) => start + (end - start) * factor
        const smoothFactor = personDetected ? 0.12 : 0.05 // Faster when tracking, slower when idle

        currentRotationRef.current.x = lerp(currentRotationRef.current.x, targetRotationRef.current.x, smoothFactor)
        currentRotationRef.current.y = lerp(currentRotationRef.current.y, targetRotationRef.current.y, smoothFactor)

        // ONLY rotate the head - body and camera stay completely still
        if (headRef.current) {
          if (isPersonNear) {
            // Mimic mode - more responsive head movement
            headRef.current.rotation.y = faceX * 1.0
            headRef.current.rotation.x = faceY * 0.6
          } else {
            // Gentle tracking or idle - smooth head movement
            headRef.current.rotation.y = currentRotationRef.current.y
            headRef.current.rotation.x = currentRotationRef.current.x
          }
        }

      } catch (error) {
        console.error('Error in animation loop:', error)
      }

      animationFrameRef.current = requestAnimationFrame(smoothUpdate)
    }

    smoothUpdate()

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
      if (idleAnimationRef.current) {
        cancelAnimationFrame(idleAnimationRef.current)
      }
    }
  }, [faceX, faceY, isPersonNear, personDetected])

  return (
    <Suspense
      fallback={
        <div className="w-full h-full flex items-center justify-center bg-black">
          <div className="text-center">
            <span className="loader"></span>
            <p className="text-white mt-4">Loading 3D Robot...</p>
          </div>
        </div>
      }
    >
      <Spline
        scene={scene}
        className={className}
        onLoad={handleLoad}
        style={{ pointerEvents: 'none' }}
      />
    </Suspense>
  )
}
