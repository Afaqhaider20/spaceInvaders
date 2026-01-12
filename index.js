const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

// Game states
const GAME_STATES = {
    GREETING: 'greeting',
    PLAYING: 'playing',
    SUCCESS: 'success',
    FAILURE: 'failure'
};

let gameState = GAME_STATES.GREETING;
let score = 0;
let level = 1;
let lastEnemyShootTime = 0;
const enemyShootInterval = 2000; // Shoot every 2 seconds (in milliseconds)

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

// Initialize enemies based on level
function createEnemies() {
    enemies.length = 0;
    // Increase difficulty with level
    const rows = 3 + Math.floor(level / 2); // More rows as level increases
    const cols = 8 + Math.floor(level / 2); // More columns as level increases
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
    
    ctx.fillStyle = 'white';
    ctx.font = '48px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('SPACE INVADERS', canvas.width / 2, 100);
    
    ctx.font = '24px Arial';
    ctx.fillText('Press SPACE or A to start', canvas.width / 2, canvas.height - 100);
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
    
    ctx.fillStyle = 'green';
    ctx.font = '48px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('VICTORY!', canvas.width / 2, 100);
    
    ctx.fillStyle = 'white';
    ctx.font = '24px Arial';
    ctx.fillText('You successfully defended Earth!', canvas.width / 2, canvas.height - 200);
    ctx.fillText(`Final Score: ${score}`, canvas.width / 2, canvas.height - 150);
    ctx.fillText('Press SPACE or A to play again', canvas.width / 2, canvas.height - 100);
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
    
    ctx.fillStyle = 'red';
    ctx.font = '48px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('DEFEATED!', canvas.width / 2, 100);
    
    ctx.fillStyle = 'white';
    ctx.font = '24px Arial';
    ctx.fillText('The aliens have invaded!', canvas.width / 2, canvas.height - 200);
    ctx.fillText(`Final Score: ${score}`, canvas.width / 2, canvas.height - 150);
    ctx.fillText('Press SPACE or A to try again', canvas.width / 2, canvas.height - 100);
}

// Check win/lose conditions
function checkGameState() {
    // Check if all enemies are destroyed (level complete)
    if (enemies.length === 0 && gameState === GAME_STATES.PLAYING) {
        // Check if there are more levels
        if (level >= 2) {
            // Game complete - show success screen
            gameState = GAME_STATES.SUCCESS;
        } else {
            // Advance to next level
            level++;
            enemyProjectiles.length = 0;
            projectiles.length = 0;
            createEnemies();
            player.position = {
                x: canvas.width / 2 - player.width / 2,
                y: canvas.height - player.height - 20
            };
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
    lastEnemyShootTime = Date.now();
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
    ctx.fillStyle = 'white';
    ctx.font = '24px Arial';
    ctx.textAlign = 'left';
    ctx.fillText(`Score: ${score}`, 20, 40);
    ctx.fillText(`Level: ${level}`, 20, 70);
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
    
    if (gameState === GAME_STATES.FAILURE) {
        drawFailureScreen();
        return;
    }
    
    // Playing state
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Draw UI
    drawUI();
    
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
                enemies.splice(j, 1);
                projectiles.splice(i, 1);
                score += 10; // Points for killing an enemy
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
    
    checkGameState();
}

animate();

addEventListener('keydown', (event) => {
    // Handle game state transitions
    if (event.key === ' ' || event.key === 'a' || event.key === 'A') {
        if (gameState === GAME_STATES.GREETING || 
            gameState === GAME_STATES.SUCCESS || 
            gameState === GAME_STATES.FAILURE) {
            event.preventDefault();
            resetGame();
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
            // Fire two projectiles side by side from center-top of player
            const spacing = 15; // Distance between the two projectiles
            projectiles.push(new Projectile({
                position: {
                    x: player.position.x + player.width / 2 - spacing,
                    y: player.position.y
                },
                velocity: {
                    x: 0,
                    y: -15  // Move upward
                }
            }));
            projectiles.push(new Projectile({
                position: {
                    x: player.position.x + player.width / 2 + spacing,
                    y: player.position.y
                },
                velocity: {
                    x: 0,
                    y: -15  // Move upward
                }
            }));
            break;
        case 'a':
        case 'A':
            // Fire two projectiles side by side from center-top of player
            const spacingA = 15; // Distance between the two projectiles
            projectiles.push(new Projectile({
                position: {
                    x: player.position.x + player.width / 2 - spacingA,
                    y: player.position.y
                },
                velocity: {
                    x: 0,
                    y: -15  // Move upward
                }
            }));
            projectiles.push(new Projectile({
                position: {
                    x: player.position.x + player.width / 2 + spacingA,
                    y: player.position.y
                },
                velocity: {
                    x: 0,
                    y: -15  // Move upward
                }
            }));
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
    }
});