import 'package:flutter/material.dart';

// Set from the "Dart defines" rows of Run on host:
//   API_BASE_URL = http://localhost:8000/api/v1
// becomes `flutter run --dart-define=API_BASE_URL=http://localhost:8000/api/v1`.
const apiBaseUrl = String.fromEnvironment('API_BASE_URL', defaultValue: '(not set)');
const appEnv = String.fromEnvironment('APP_ENV', defaultValue: 'dev');

void main() => runApp(const HelloApp());

class HelloApp extends StatelessWidget {
  const HelloApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Flutter Hello',
      theme: ThemeData(colorSchemeSeed: Colors.indigo, useMaterial3: true),
      home: const HomePage(),
    );
  }
}

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  int _taps = 0;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Flutter Hello')),
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text('API_BASE_URL', style: text.labelLarge),
            Text(apiBaseUrl, style: text.titleMedium),
            const SizedBox(height: 16),
            Text('APP_ENV', style: text.labelLarge),
            Text(appEnv, style: text.titleMedium),
            const SizedBox(height: 32),
            Text('Taps: $_taps', style: text.headlineMedium),
            const SizedBox(height: 8),
            const Text('Edit this file, then press Hot reload.\nTaps survive a reload but not a restart.', textAlign: TextAlign.center),
          ],
        ),
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: () => setState(() => _taps++),
        child: const Icon(Icons.add),
      ),
    );
  }
}
