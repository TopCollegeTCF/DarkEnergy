import Phaser from 'phaser';
import { GAME_CONFIG } from './app/config';
import { mountShell } from './frontend/ui/Shell';

new Phaser.Game({ ...GAME_CONFIG, callbacks: { preBoot: mountShell } });
