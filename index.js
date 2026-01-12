const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

// Game states
const GAME_STATES = {
    GREETING: 'greeting',
    PLAYING: 'playing',
    LEVEL_COMPLETE: 'level_complete',
    SUCCESS: 'success',
    FAILURE: 'failure'
};

let gameState = GAME_STATES.GREETING;
let score = 0;
let level = 1;
let lastEnemyShootTime = 0;
const enemyShootInterval = 2000; // Shoot every 2 seconds (in milliseconds)
let lastPlayerShootTime = 0;
let canShoot = true;
let spacePressed = false;
let rapidFireEnabled = false;
let rapidFireEndTime = 0;

// Theme color
const PRIMARY_COLOR = '#15ff00';

// Load screen images
const greetingImage = new Image();
greetingImage.src = './img/alienGreeting.png';

const successImage = new Image();
successImage.src = './img/satisfiedAlien.png';

const failureImage = new Image();
failureImage.src = './img/shockedAlien.png';

class Player {
    constructor(){
        this.velocity = {
            x: 0,
            y: 0
        }
        // Initialize position immediately so it's available before image loads
        this.position = {
            x: canvas.width / 2 - 50,
            y: canvas.height - 120
        }
        this.rotation = 0;
        const image = new Image();
        image.src = './img/player.png';
        image.onload = () => {
            // Update position once image is loaded (in case canvas size changed)
            this.position = {
                x: canvas.width / 2 - this.width / 2,
                y: canvas.height - this.height - 20
            }
        }
        this.image = image;
        this.width = 100;
        this.height = 100;
    }

    draw(){
        // Only draw if image is loaded and position exists
        if (this.image.complete && this.position) {
            ctx.save();
            // Translate to center of player for rotation
            ctx.translate(this.position.x + this.width / 2, this.position.y + this.height / 2);
            // Apply rotation
            ctx.rotate(this.rotation);
            // Draw image centered
            ctx.drawImage(this.image, -this.width / 2, -this.height / 2, this.width, this.height);
            ctx.restore();
        }
    }

    update(){
        this.position.x += this.velocity.x;
        this.position.y += this.velocity.y;
        
        // Update rotation based on horizontal movement
        const maxRotation = 0.15; // Maximum tilt angle in radians (~8.6 degrees)
        const rotationSpeed = 0.05; // How fast rotation changes
        
        if (this.velocity.x > 0) {
            // Moving right - tilt right (negative rotation)
            this.rotation = Math.max(-maxRotation, this.rotation - rotationSpeed);
        } else if (this.velocity.x < 0) {
            // Moving left - tilt left (positive rotation)
            this.rotation = Math.min(maxRotation, this.rotation + rotationSpeed);
        } else {
            // Not moving - return to center
            if (this.rotation > 0) {
                this.rotation = Math.max(0, this.rotation - rotationSpeed);
            } else if (this.rotation < 0) {
                this.rotation = Math.min(0, this.rotation + rotationSpeed);
            }
        }
        
        // Keep player within canvas bounds
        if (this.position.x < 0) this.position.x = 0;
        if (this.position.x + this.width > canvas.width) this.position.x = canvas.width - this.width;
        if (this.position.y < 0) this.position.y = 0;
        if (this.position.y + this.height > canvas.height) this.position.y = canvas.height - this.height;
    }
}

class Projectile {
    constructor({position, velocity, color = 'red'}){
        this.position = position;
        this.velocity = velocity;
        this.radius = 3;  // Smaller size
        this.color = color;
    }
    draw(){
        ctx.beginPath();
        ctx.arc(this.position.x, this.position.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.closePath();
    }
    update(){
        this.position.x += this.velocity.x;
        this.position.y += this.velocity.y;
    }
}

class Enemy {
    constructor({position, imageSrc}){
        this.position = position;
        this.velocity = {
            x: 1,
            y: 0
        };
        const image = new Image();
        image.src = imageSrc;
        this.image = image;
        this.width = 60;
        this.height = 60;
        this.health = 2; // Enemies take 2 hits to die
        this.maxHealth = 2;
    }

    draw(){
        if (this.image.complete) {
            ctx.drawImage(this.image, this.position.x, this.position.y, this.width, this.height);
        }
    }

    update(){
        this.position.x += this.velocity.x;
    }
}

class Powerup {
    constructor({position}){
        this.position = position;
        this.velocity = {
            x: 0,
            y: 3
        };
        this.width = 40;
        this.height = 40;
        this.type = 'rapidFire'; // For now, only rapid fire powerup
    }

    draw(){
        ctx.fillStyle = PRIMARY_COLOR;
        ctx.strokeStyle = PRIMARY_COLOR;
        ctx.lineWidth = 2;
        
        // Draw a star/powerup shape
        ctx.beginPath();
        const centerX = this.position.x + this.width / 2;
        const centerY = this.position.y + this.height / 2;
        const outerRadius = this.width / 2;
        const innerRadius = outerRadius / 2;
        
        for (let i = 0; i < 10; i++) {
            const angle = (Math.PI * i) / 5;
            const radius = i % 2 === 0 ? outerRadius : innerRadius;
            const x = centerX + Math.cos(angle) * radius;
            const y = centerY + Math.sin(angle) * radius;
            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    update(){
        this.position.y += this.velocity.y;
    }
}

class Particle {
    constructor(x, y, velocity){
        this.x = x;
        this.y = y;
        this.velocity = velocity;
    }
}

const player = new Player();
const projectiles = []; // Player projectiles
const enemyProjectiles = []; // Enemy projectiles
const enemies = [];
const powerups = [];

// Initialize enemies based on level
function createEnemies() {
    enemies.length = 0;
    // Increase difficulty with level (up to 4 levels)
    const rows = 3 + Math.floor((level - 1) / 2); // More rows as level increases
    const cols = 8 + Math.floor((level - 1) / 2); // More columns as level increases
    const enemyWidth = 60;
    const enemyHeight = 60;
    const spacing = 80;
    const startX = Math.max(50, (canvas.width - (cols * spacing)) / 2);
    const startY = 100;

    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const imageSrc = row % 2 === 0 ? './img/alien1.png' : './img/alien2.png';
            enemies.push(new Enemy({
                position: {
                    x: startX + col * spacing,
                    y: startY + row * spacing
                },
                imageSrc: imageSrc
            }));
        }
    }
}

// Spawn powerup randomly when enemy is destroyed
function maybeSpawnPowerup(position) {
    // 3% chance to spawn powerup (reduced frequency)
    if (Math.random() < 0.03) {
        powerups.push(new Powerup({
            position: {
                x: position.x,
                y: position.y
            }
        }));
    }
}

// Enemy shooting function
function enemyShoot() {
    if (enemies.length === 0) return;
    
    // Randomly select an enemy to shoot
    const randomEnemy = enemies[Math.floor(Math.random() * enemies.length)];
    
    enemyProjectiles.push(new Projectile({
        position: {
            x: randomEnemy.position.x + randomEnemy.width / 2,
            y: randomEnemy.position.y + randomEnemy.height
        },
        velocity: {
            x: 0,
            y: 5 + level // Faster projectiles as level increases
        },
        color: 'yellow'
    }));
}

// Collision detection between projectile and enemy
function checkCollision(projectile, enemy) {
    return (
        projectile.position.x + projectile.radius > enemy.position.x &&
        projectile.position.x - projectile.radius < enemy.position.x + enemy.width &&
        projectile.position.y + projectile.radius > enemy.position.y &&
        projectile.position.y - projectile.radius < enemy.position.y + enemy.height
    );
}

// Collision detection between projectile and player
function checkPlayerCollision(projectile, player) {
    return (
        projectile.position.x + projectile.radius > player.position.x &&
        projectile.position.x - projectile.radius < player.position.x + player.width &&
        projectile.position.y + projectile.radius > player.position.y &&
        projectile.position.y - projectile.radius < player.position.y + player.height
    );
}

// Button data structure
let currentButton = null;

// Draw button helper function
function drawButton(x, y, width, height, text) {
    // Store button data for click detection
    currentButton = { x, y, width, height, text };
    
    // Draw button background (black fill)
    ctx.fillStyle = 'black';
    ctx.fillRect(x - width / 2, y - height / 2, width, height);
    
    // Draw button border (#15ff00)
    ctx.strokeStyle = PRIMARY_COLOR;
    ctx.lineWidth = 3;
    ctx.strokeRect(x - width / 2, y - height / 2, width, height);
    
    // Draw button text (#15ff00)
    ctx.fillStyle = PRIMARY_COLOR;
    ctx.font = '24px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
}

// Check if click is on button
function isClickOnButton(mouseX, mouseY, button) {
    if (!button) return false;
    return (
        mouseX >= button.x - button.width / 2 &&
        mouseX <= button.x + button.width / 2 &&
        mouseY >= button.y - button.height / 2 &&
        mouseY <= button.y + button.height / 2
    );
}

// Handle button clicks
function handleButtonClick() {
    if (gameState === GAME_STATES.GREETING) {
        resetGame();
    } else if (gameState === GAME_STATES.LEVEL_COMPLETE) {
        // Advance to next level
        level++;
        enemyProjectiles.length = 0;
        projectiles.length = 0;
        powerups.length = 0;
        rapidFireEnabled = false;
        createEnemies();
        player.position = {
            x: canvas.width / 2 - player.width / 2,
            y: canvas.height - player.height - 20
        };
        player.velocity = { x: 0, y: 0 };
        gameState = GAME_STATES.PLAYING;
    } else if (gameState === GAME_STATES.SUCCESS || gameState === GAME_STATES.FAILURE) {
        resetGame();
    }
}

// Draw greeting screen
function drawGreetingScreen() {
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    if (greetingImage.complete) {
        const imgWidth = 400;
        const imgHeight = 400;
        const x = canvas.width / 2 - imgWidth / 2;
        const y = canvas.height / 2 - imgHeight / 2;
        ctx.drawImage(greetingImage, x, y, imgWidth, imgHeight);
    }
    
    ctx.fillStyle = PRIMARY_COLOR;
    ctx.font = '48px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('SPACE INVADERS', canvas.width / 2, 100);
    
    // Draw start button
    drawButton(canvas.width / 2, canvas.height - 100, 300, 50, 'Start');
}

// Draw success screen
function drawSuccessScreen() {
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    if (successImage.complete) {
        const imgWidth = 400;
        const imgHeight = 400;
        const x = canvas.width / 2 - imgWidth / 2;
        const y = canvas.height / 2 - imgHeight / 2;
        ctx.drawImage(successImage, x, y, imgWidth, imgHeight);
    }
    
    ctx.fillStyle = PRIMARY_COLOR;
    ctx.font = '48px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('VICTORY!', canvas.width / 2, 100);
    
    ctx.font = '24px Arial';
    ctx.fillText('You successfully defended Earth!', canvas.width / 2, canvas.height - 250);
    ctx.fillText(`Final Score: ${score}`, canvas.width / 2, canvas.height - 200);
    
    // Draw try again button
    drawButton(canvas.width / 2, canvas.height - 100, 300, 50, 'Try Again');
}

// Draw level complete screen
function drawLevelCompleteScreen() {
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    if (successImage.complete) {
        const imgWidth = 300;
        const imgHeight = 300;
        const x = canvas.width / 2 - imgWidth / 2;
        const y = canvas.height / 2 - imgHeight / 2 - 50;
        ctx.drawImage(successImage, x, y, imgWidth, imgHeight);
    }
    
    ctx.fillStyle = PRIMARY_COLOR;
    ctx.font = '48px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`LEVEL ${level} COMPLETE!`, canvas.width / 2, 100);
    
    ctx.font = '24px Arial';
    ctx.fillText(`Score: ${score}`, canvas.width / 2, canvas.height - 200);
    
    // Draw next level button
    drawButton(canvas.width / 2, canvas.height - 100, 300, 50, 'Next Level');
}

// Draw failure screen
function drawFailureScreen() {
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    if (failureImage.complete) {
        const imgWidth = 400;
        const imgHeight = 400;
        const x = canvas.width / 2 - imgWidth / 2;
        const y = canvas.height / 2 - imgHeight / 2;
        ctx.drawImage(failureImage, x, y, imgWidth, imgHeight);
    }
    
    ctx.fillStyle = PRIMARY_COLOR;
    ctx.font = '48px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('DEFEATED!', canvas.width / 2, 100);
    
    ctx.font = '24px Arial';
    ctx.fillText('The aliens have invaded!', canvas.width / 2, canvas.height - 250);
    ctx.fillText(`Final Score: ${score}`, canvas.width / 2, canvas.height - 200);
    
    // Draw try again button
    drawButton(canvas.width / 2, canvas.height - 100, 300, 50, 'Try Again');
}

// Check win/lose conditions
function checkGameState() {
    // Check if all enemies are destroyed (level complete)
    if (enemies.length === 0 && gameState === GAME_STATES.PLAYING) {
        // Check if there are more levels (4 total levels)
        if (level >= 4) {
            // Game complete - show success screen
            gameState = GAME_STATES.SUCCESS;
        } else {
            // Show level complete screen
            gameState = GAME_STATES.LEVEL_COMPLETE;
        }
        return;
    }
    
    // Check if any enemy reached the bottom (lose)
    for (let enemy of enemies) {
        if (enemy.position.y + enemy.height >= player.position.y) {
            gameState = GAME_STATES.FAILURE;
            return;
        }
    }
}

// Reset game
function resetGame() {
    gameState = GAME_STATES.PLAYING;
    score = 0;
    level = 1;
    projectiles.length = 0;
    enemyProjectiles.length = 0;
    powerups.length = 0;
    lastEnemyShootTime = Date.now();
    lastPlayerShootTime = 0;
    canShoot = true;
    spacePressed = false;
    rapidFireEnabled = false;
    rapidFireEndTime = 0;
    createEnemies();
    player.position = {
        x: canvas.width / 2 - player.width / 2,
        y: canvas.height - player.height - 20
    };
    player.velocity = { x: 0, y: 0 };
    player.rotation = 0; // Reset rotation
}

// Draw UI (score and level)
function drawUI() {
    ctx.fillStyle = PRIMARY_COLOR;
    ctx.font = '24px Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Score: ${score}`, 20, 40);
    ctx.fillText(`Level: ${level}`, 20, 70);
    
    // Show rapid fire status
    if (rapidFireEnabled) {
        const timeLeft = Math.ceil((rapidFireEndTime - Date.now()) / 1000);
        ctx.fillText(`Rapid Fire: ${timeLeft}s`, 20, 100);
    }
}

// Draw controls on the right side
function drawControls() {
    const controlsX = canvas.width - 200;
    const controlsY = 40;
    const buttonSize = 30;
    const spacing = 10;
    
    ctx.fillStyle = PRIMARY_COLOR;
    ctx.font = '18px Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('CONTROLS', controlsX, controlsY);
    
    let yPos = controlsY + 40;
    
    // Arrow keys
    ctx.font = '14px Arial';
    ctx.fillText('Move:', controlsX, yPos);
    yPos += 30;
    
    // Up arrow
    drawKeyButton(controlsX + 20, yPos, buttonSize, buttonSize, '↑');
    // Left, Down, Right
    drawKeyButton(controlsX, yPos + buttonSize + spacing, buttonSize, buttonSize, '←');
    drawKeyButton(controlsX + 20, yPos + buttonSize + spacing, buttonSize, buttonSize, '↓');
    drawKeyButton(controlsX + 40, yPos + buttonSize + spacing, buttonSize, buttonSize, '→');
    
    yPos += (buttonSize + spacing) * 2 + 20;
    
    // Spacebar
    ctx.fillText('Shoot:', controlsX, yPos);
    yPos += 30;
    drawKeyButton(controlsX, yPos, buttonSize * 3, buttonSize, 'SPACE');
}

// Draw a keyboard button
function drawKeyButton(x, y, width, height, text) {
    // Button background
    ctx.fillStyle = 'black';
    ctx.fillRect(x, y, width, height);
    
    // Button border
    ctx.strokeStyle = PRIMARY_COLOR;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, width, height);
    
    // Button text
    ctx.fillStyle = PRIMARY_COLOR;
    ctx.font = '12px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + width / 2, y + height / 2);
}

// Fire projectiles function
function fireProjectiles() {
    const spacing = 15;
    projectiles.push(new Projectile({
        position: {
            x: player.position.x + player.width / 2 - spacing,
            y: player.position.y
        },
        velocity: {
            x: 0,
            y: -15
        },
        color: PRIMARY_COLOR
    }));
    projectiles.push(new Projectile({
        position: {
            x: player.position.x + player.width / 2 + spacing,
            y: player.position.y
        },
        velocity: {
            x: 0,
            y: -15
        },
        color: PRIMARY_COLOR
    }));
}

const animate = () => {
    window.requestAnimationFrame(animate);
    
    if (gameState === GAME_STATES.GREETING) {
        drawGreetingScreen();
        return;
    }
    
    if (gameState === GAME_STATES.SUCCESS) {
        drawSuccessScreen();
        return;
    }
    
    if (gameState === GAME_STATES.LEVEL_COMPLETE) {
        drawLevelCompleteScreen();
        return;
    }
    
    if (gameState === GAME_STATES.FAILURE) {
        drawFailureScreen();
        return;
    }
    
    // Playing state
    currentButton = null; // Reset button when playing
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Draw UI
    drawUI();
    
    // Check rapid fire expiration
    if (rapidFireEnabled && Date.now() > rapidFireEndTime) {
        rapidFireEnabled = false;
    }
    
    // Rapid fire logic (if enabled and spacebar is held)
    if (rapidFireEnabled && spacePressed && gameState === GAME_STATES.PLAYING) {
        const currentTime = Date.now();
        if (currentTime - lastPlayerShootTime > 100) { // Rapid fire every 100ms
            fireProjectiles();
            lastPlayerShootTime = currentTime;
        }
    }
    
    // Enemy shooting logic
    const currentTime = Date.now();
    if (currentTime - lastEnemyShootTime > enemyShootInterval) {
        enemyShoot();
        lastEnemyShootTime = currentTime;
    }
    
    // Update enemies
    let shouldMoveDown = false;
    let enemySpeed = 1 + (level * 0.3); // Faster movement as level increases
    
    for (let enemy of enemies) {
        enemy.velocity.x = enemySpeed * (enemy.velocity.x > 0 ? 1 : -1);
        if (enemy.position.x + enemy.width >= canvas.width || enemy.position.x <= 0) {
            shouldMoveDown = true;
            break;
        }
    }
    
    if (shouldMoveDown) {
        for (let enemy of enemies) {
            enemy.velocity.x *= -1;
            enemy.position.y += 20;
        }
    }
    
    // Update and draw enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        enemy.update();
        enemy.draw();
    }
    
    player.update();
    player.draw();
    
    // Update and draw player projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
        const projectile = projectiles[i];
        projectile.update();
        projectile.draw();
        
        // Check collision with enemies
        for (let j = enemies.length - 1; j >= 0; j--) {
            const enemy = enemies[j];
            if (checkCollision(projectile, enemy)) {
                // Reduce enemy health
                enemy.health--;
                // Remove projectile
                projectiles.splice(i, 1);
                
                // If enemy health reaches 0, destroy it
                if (enemy.health <= 0) {
                    const enemyPos = { x: enemy.position.x + enemy.width / 2, y: enemy.position.y + enemy.height / 2 };
                    enemies.splice(j, 1);
                    score += 10; // Points for killing an enemy
                    maybeSpawnPowerup(enemyPos);
                }
                break;
            }
        }
        
        // Remove projectiles that go off screen
        if (projectile.position.y + projectile.radius < 0 || 
            projectile.position.x + projectile.radius < 0 ||
            projectile.position.x - projectile.radius > canvas.width) {
            projectiles.splice(i, 1);
        }
    }
    
    // Update and draw enemy projectiles
    for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
        const projectile = enemyProjectiles[i];
        projectile.update();
        projectile.draw();
        
        // Check collision with player
        if (checkPlayerCollision(projectile, player)) {
            gameState = GAME_STATES.FAILURE;
            enemyProjectiles.splice(i, 1);
            break;
        }
        
        // Remove projectiles that go off screen
        if (projectile.position.y - projectile.radius > canvas.height || 
            projectile.position.x + projectile.radius < 0 ||
            projectile.position.x - projectile.radius > canvas.width) {
            enemyProjectiles.splice(i, 1);
        }
    }
    
    // Update and draw powerups
    for (let i = powerups.length - 1; i >= 0; i--) {
        const powerup = powerups[i];
        powerup.update();
        powerup.draw();
        
        // Check collision with player
        if (powerup.position.x + powerup.width > player.position.x &&
            powerup.position.x < player.position.x + player.width &&
            powerup.position.y + powerup.height > player.position.y &&
            powerup.position.y < player.position.y + player.height) {
            // Activate rapid fire
            rapidFireEnabled = true;
            rapidFireEndTime = Date.now() + 10000; // 10 seconds
            powerups.splice(i, 1);
        }
        
        // Remove powerups that go off screen
        if (powerup.position.y > canvas.height) {
            powerups.splice(i, 1);
        }
    }
    
    checkGameState();
}

animate();

// Mouse click handler for buttons
canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;
    
    if (isClickOnButton(mouseX, mouseY, currentButton)) {
        handleButtonClick();
    }
});

addEventListener('keydown', (event) => {
    // Handle game state transitions (spacebar still works as alternative)
    if (event.key === ' ') {
        if (gameState === GAME_STATES.GREETING || 
            gameState === GAME_STATES.SUCCESS || 
            gameState === GAME_STATES.FAILURE ||
            gameState === GAME_STATES.LEVEL_COMPLETE) {
            event.preventDefault();
            handleButtonClick();
            return;
        }
    }
    
    // Only handle game controls when playing
    if (gameState !== GAME_STATES.PLAYING) {
        return;
    }
    
    switch(event.key){
        case 'ArrowLeft':
            player.velocity.x = -5;
            break;
        case 'ArrowRight':
            player.velocity.x = 5;
            break;
        case 'ArrowUp':
            player.velocity.y = -5;
            break;
        case 'ArrowDown':
            player.velocity.y = 5;
            break;
        case ' ':
            event.preventDefault(); // Prevent page scroll
            spacePressed = true;
            // Only fire on press if rapid fire is not enabled
            if (!rapidFireEnabled && canShoot) {
                fireProjectiles();
                canShoot = false;
                lastPlayerShootTime = Date.now();
            }
            break;
        case 'a':
        case 'A':
            // Fire on press (same as spacebar)
            if (canShoot) {
                fireProjectiles();
                canShoot = false;
                lastPlayerShootTime = Date.now();
            }
            break;
    }
});

addEventListener('keyup', (event) => {
    switch(event.key){
        case 'ArrowLeft':
        case 'ArrowRight':
            player.velocity.x = 0;
            break;
        case 'ArrowUp':
        case 'ArrowDown':
            player.velocity.y = 0;
            break;
        case ' ':
            spacePressed = false;
            canShoot = true; // Allow shooting again when released
            break;
        case 'a':
        case 'A':
            canShoot = true; // Allow shooting again when released
            break;
    }
});