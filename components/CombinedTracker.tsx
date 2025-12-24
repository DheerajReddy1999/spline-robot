'use client'

import { useRef, useEffect, useState } from 'react'
import Webcam from 'react-webcam'
import { usePoseDetection } from '@/hooks/usePoseDetection'
import { useFaceDetection, FacePosition } from '@/hooks/useFaceDetection'

interface CombinedTrackerProps {
  onPositionDetected: (position: { x: number; y: number; isPersonNear: boolean; personDetected: boolean }) => void
  showWebcam?: boolean
}

export function CombinedTracker({ onPositionDetected, showWebcam = false }: CombinedTrackerProps) {
  const webcamRef = useRef<Webcam>(null)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)
  const onPositionDetectedRef = useRef(onPositionDetected)
  const lastPositionRef = useRef({ x: 0, y: 0, isPersonNear: false, personDetected: false })

  // Keep callback ref updated without causing re-renders
  useEffect(() => {
    onPositionDetectedRef.current = onPositionDetected
  }, [onPositionDetected])

  // Body detection for distant tracking
  const {
    detectPose,
    bodyPosition,
    isLoading: bodyLoading,
    error: bodyError,
    isReady: bodyReady
  } = usePoseDetection()

  // Face detection for close-up mimicking
  const {
    detectFace,
    facePosition,
    isLoading: faceLoading,
    error: faceError,
    isReady: faceReady
  } = useFaceDetection()

  // Local state only for UI display
  const [displayPosition, setDisplayPosition] = useState({
    x: 0,
    y: 0,
    isPersonNear: false,
    personDetected: false
  })

  // Determine if person is "near" based on face size
  const checkIsPersonNear = (facePos: FacePosition | null): boolean => {
    if (!facePos) return false
    return facePos.width > 0.15
  }

  // Process position changes - using refs to avoid dependency issues
  useEffect(() => {
    let isFaceNear = false
    let position = { x: 0, y: 0 }
    let personDetected = false

    if (facePosition && facePosition.confidence > 0.6) {
      isFaceNear = checkIsPersonNear(facePosition)
      position = { x: facePosition.x, y: -facePosition.y }
      personDetected = true
    } else if (bodyPosition && bodyPosition.confidence > 0.3) {
      position = { x: bodyPosition.x, y: bodyPosition.y }
      personDetected = true
      isFaceNear = false
    }

    const prev = lastPositionRef.current
    const hasChanged =
      Math.abs(prev.x - position.x) > 0.01 ||
      Math.abs(prev.y - position.y) > 0.01 ||
      prev.isPersonNear !== isFaceNear ||
      prev.personDetected !== personDetected

    if (hasChanged) {
      const newPosition = {
        x: position.x,
        y: position.y,
        isPersonNear: isFaceNear,
        personDetected
      }
      lastPositionRef.current = newPosition
      setDisplayPosition(newPosition)

      // Use ref to call callback - avoids dependency issues
      onPositionDetectedRef.current(newPosition)
    }
  }, [facePosition, bodyPosition])

  // Detection loop using setInterval for stability (not requestAnimationFrame)
  useEffect(() => {
    if (!bodyReady && !faceReady) return

    // Use setInterval instead of requestAnimationFrame for more stable long-running
    intervalRef.current = setInterval(() => {
      if (webcamRef.current?.video) {
        const video = webcamRef.current.video
        if (video.readyState === 4) {
          if (faceReady) detectFace(video)
          if (bodyReady) detectPose(video)
        }
      }
    }, 100) // Run detection every 100ms

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [bodyReady, faceReady, detectFace, detectPose])

  const isLoading = bodyLoading || faceLoading
  const error = bodyError || faceError
  const isReady = bodyReady || faceReady

  return (
    <div className="fixed top-4 right-4 z-50">
      {isLoading && (
        <div className="bg-blue-500/80 text-white px-4 py-2 rounded-lg mb-2">
          Loading AI models...
        </div>
      )}

      {error && (
        <div className="bg-red-500/80 text-white px-4 py-2 rounded-lg mb-2">
          Error: {error}
        </div>
      )}

      {isReady && !displayPosition.personDetected && (
        <div className="bg-yellow-500/80 text-white px-4 py-2 rounded-lg mb-2">
          Ready - Looking for person...
        </div>
      )}

      {displayPosition.personDetected && !displayPosition.isPersonNear && (
        <div className="bg-green-500/80 text-white px-4 py-2 rounded-lg mb-2">
          Person detected - Tracking
        </div>
      )}

      {displayPosition.isPersonNear && (
        <div className="bg-purple-500/80 text-white px-4 py-2 rounded-lg mb-2 animate-pulse">
          Close up - Mimicking mode!
        </div>
      )}

      <Webcam
        ref={webcamRef}
        audio={false}
        screenshotFormat="image/jpeg"
        videoConstraints={{
          width: 640,
          height: 480,
          facingMode: 'user'
        }}
        className={`rounded-lg border-2 ${
          displayPosition.isPersonNear
            ? 'border-purple-500'
            : displayPosition.personDetected
            ? 'border-green-500'
            : 'border-gray-500'
        } ${showWebcam ? 'opacity-100' : 'opacity-0 w-0 h-0'}`}
        style={{ maxWidth: '200px' }}
        onUserMedia={() => console.log('Webcam started!')}
        onUserMediaError={(err) => console.error('Webcam error:', err)}
      />

      {showWebcam && displayPosition.personDetected && (
        <div className="mt-2 bg-black/80 text-white px-3 py-2 rounded-lg text-xs font-mono">
          <div>X: {displayPosition.x.toFixed(2)}</div>
          <div>Y: {displayPosition.y.toFixed(2)}</div>
          <div>Mode: {displayPosition.isPersonNear ? 'MIMIC' : 'TRACK'}</div>
          {facePosition && <div>Face: {(facePosition.width * 100).toFixed(0)}% screen</div>}
        </div>
      )}

      {showWebcam && isReady && (
        <div className="mt-2 bg-black/80 text-white px-3 py-2 rounded-lg text-xs">
          <div>Body AI: {bodyReady ? '✓' : '✗'}</div>
          <div>Face AI: {faceReady ? '✓' : '✗'}</div>
          <div>Video: {webcamRef.current?.video?.readyState === 4 ? '✓' : '✗'}</div>
        </div>
      )}
    </div>
  )
}
