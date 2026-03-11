#!/usr/bin/env node

/**
 * VibeForge Deployment Helper
 * Node.js-based deployment verification and build script
 * Safe to run in any environment (no bash dependencies)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const frontendPath = path.join(projectRoot, 'frontend_app');

// ANSI color codes
const colors = {
  red: '\x1b[0;31m',
  green: '\x1b[0;32m',
  yellow: '\x1b[1;33m',
  reset: '\x1b[0m',
};

function log(color, message) {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function checkFile(filePath, label) {
  const fullPath = path.join(frontendPath, filePath);
  if (fs.existsSync(fullPath)) {
    log('green', `✓ ${label}`);
    return true;
  } else {
    log('red', `✗ Missing: ${filePath}`);
    return false;
  }
}

async function main() {
  log('yellow', '=========================================');
  log('yellow', 'VibeForge Deployment Verification');
  log('yellow', '=========================================\n');

  let allChecks = true;

  // Check required files
  log('yellow', '[1/4] Checking configuration files...');
  const requiredFiles = [
    ['package.json', 'package.json'],
    ['vite.config.js', 'vite.config.js'],
    ['tsconfig.json', 'tsconfig.json'],
    ['tailwind.config.js', 'tailwind.config.js'],
    ['postcss.config.js', 'postcss.config.js'],
    ['.env.example', '.env.example'],
  ];

  for (const [file, label] of requiredFiles) {
    if (!checkFile(file, label)) {
      allChecks = false;
    }
  }
  console.log();

  // Check node_modules
  log('yellow', '[2/4] Checking dependencies...');
  const nodeModulesPath = path.join(frontendPath, 'node_modules');
  if (fs.existsSync(nodeModulesPath)) {
    log('green', '✓ Dependencies installed');
  } else {
    log('yellow', '⚠ node_modules not found - run "npm install" in frontend_app/');
  }
  console.log();

  // Check build output
  log('yellow', '[3/4] Checking build status...');
  const distPath = path.join(frontendPath, 'dist');
  if (fs.existsSync(distPath)) {
    log('green', '✓ Production build ready (dist/ exists)');
  } else {
    log('yellow', '⚠ Build not yet created - run "npm run build" in frontend_app/');
  }
  console.log();

  // Summary
  log('yellow', '[4/4] Deployment Summary');
  log('yellow', '=========================================\n');

  if (allChecks) {
    log('green', '✓ All checks passed - ready for deployment!\n');
  } else {
    log('red', '✗ Some checks failed - review above\n');
  }

  log('yellow', 'Next Steps:');
  console.log('1. cd frontend_app');
  console.log('2. npm install (if not done)');
  console.log('3. npm run build');
  console.log('4. Deploy dist/ folder to hosting:\n');
  console.log('   - Vercel CLI: vercel deploy --prod');
  console.log('   - GitHub: Push to repo (auto-deploy via Vercel)');
  console.log('   - Manual: Upload dist/ to your hosting provider\n');

  log('yellow', '=========================================\n');

  process.exit(allChecks ? 0 : 1);
}

main().catch((error) => {
  log('red', `Error: ${error.message}`);
  process.exit(1);
});
