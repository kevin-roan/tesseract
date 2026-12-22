package com.kevinroan.tesseract.island

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.SystemClock
import kotlin.math.sqrt

/** Fires once per deliberate shake: several strong jolts within a short window, then a pause. */
class ShakeDetector(context: Context, private val onShake: () -> Unit) : SensorEventListener {
  private companion object {
    const val JOLT_G = 2.3f
    const val JOLTS = 3
    const val JOLT_GAP_MS = 80L
    const val WINDOW_MS = 900L
    const val COOLDOWN_MS = 1500L
  }

  private val manager = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
  private val jolts = ArrayDeque<Long>()
  private var firedAt = 0L
  private var listening = false

  fun start() {
    if (listening) return
    val sensor = manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
    listening = manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI)
  }

  fun stop() {
    if (!listening) return
    manager.unregisterListener(this)
    listening = false
    jolts.clear()
  }

  override fun onSensorChanged(event: SensorEvent) {
    val (x, y, z) = event.values
    if (sqrt(x * x + y * y + z * z) / SensorManager.GRAVITY_EARTH < JOLT_G) return
    val now = SystemClock.elapsedRealtime()
    if (now - firedAt < COOLDOWN_MS) return
    if (jolts.isNotEmpty() && now - jolts.last() < JOLT_GAP_MS) return
    while (jolts.isNotEmpty() && now - jolts.first() > WINDOW_MS) jolts.removeFirst()
    jolts.addLast(now)
    if (jolts.size < JOLTS) return
    jolts.clear()
    firedAt = now
    onShake()
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
}
