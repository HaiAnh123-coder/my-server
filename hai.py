import random
import sys

import pygame



WIDTH, HEIGHT = 800, 600
FPS = 60

pygame.init()
screen = pygame.display.set_mode((WIDTH, HEIGHT))
pygame.display.set_caption("Game Ban Sung")
clock = pygame.time.Clock()
font = pygame.font.SysFont("arial", 32)
small_font = pygame.font.SysFont("arial", 24)


class Player(pygame.sprite.Sprite):
    def __init__(self):
        super().__init__()
        self.image = pygame.Surface((50, 40), pygame.SRCALPHA)
        pygame.draw.polygon(
            self.image,
            (50, 220, 255),
            [(25, 0), (50, 40), (33, 34), (25, 40), (17, 34), (0, 40)],
        )
        pygame.draw.rect(self.image, (220, 240, 255), (20, 15, 10, 25))
        self.rect = self.image.get_rect(center=(WIDTH // 2, HEIGHT - 55))
        self.speed = 7
        self.health = 3
        self.shoot_delay = 250
        self.last_shot = 0

    def update(self):
        keys = pygame.key.get_pressed()
        if keys[pygame.K_LEFT] or keys[pygame.K_a]:
            self.rect.x -= self.speed
        if keys[pygame.K_RIGHT] or keys[pygame.K_d]:
            self.rect.x += self.speed
        if keys[pygame.K_UP] or keys[pygame.K_w]:
            self.rect.y -= self.speed
        if keys[pygame.K_DOWN] or keys[pygame.K_s]:
            self.rect.y += self.speed

        self.rect.left = max(0, self.rect.left)
        self.rect.right = min(WIDTH, self.rect.right)
        self.rect.top = max(0, self.rect.top)
        self.rect.bottom = min(HEIGHT, self.rect.bottom)

    def shoot(self):
        now = pygame.time.get_ticks()
        if now - self.last_shot >= self.shoot_delay:
            bullet = Bullet(self.rect.centerx, self.rect.top)
            bullets.add(bullet)
            all_sprites.add(bullet)
            self.last_shot = now


class Bullet(pygame.sprite.Sprite):
    def __init__(self, x, y):
        super().__init__()
        self.image = pygame.Surface((6, 18))
        self.image.fill((255, 240, 80))
        self.rect = self.image.get_rect(center=(x, y))
        self.speed = -12

    def update(self):
        self.rect.y += self.speed
        if self.rect.bottom < 0:
            self.kill()


class Enemy(pygame.sprite.Sprite):
    def __init__(self):
        super().__init__()
        self.image = pygame.Surface((42, 36), pygame.SRCALPHA)
        pygame.draw.polygon(
            self.image,
            (255, 90, 90),
            [(21, 36), (42, 0), (27, 8), (21, 0), (15, 8), (0, 0)],
        )
        self.rect = self.image.get_rect(
            center=(random.randint(21, WIDTH - 21), random.randint(-120, -40))
        )
        self.speed = random.randint(2, 5)

    def update(self):
        self.rect.y += self.speed
        if self.rect.top > HEIGHT:
            self.kill()


all_sprites = pygame.sprite.Group()
bullets = pygame.sprite.Group()
enemies = pygame.sprite.Group()
player = Player()
all_sprites.add(player)

score = 0
running = True
game_over = False
spawn_delay = 700
last_spawn = pygame.time.get_ticks()


def draw_text(text, y, current_font=font, color=(255, 255, 255)):
    image = current_font.render(text, True, color)
    rect = image.get_rect(center=(WIDTH // 2, y))
    screen.blit(image, rect)


while running:
    clock.tick(FPS)

    for event in pygame.event.get():
        if event.type == pygame.QUIT:
            running = False
        if event.type == pygame.KEYDOWN:
            if event.key == pygame.K_ESCAPE:
                running = False
            if event.key == pygame.K_r and game_over:
                player = Player()
                all_sprites = pygame.sprite.Group()
                bullets = pygame.sprite.Group()
                enemies = pygame.sprite.Group()
                all_sprites.add(player)
                score = 0
                spawn_delay = 700
                game_over = False
                last_spawn = pygame.time.get_ticks()

    if not game_over:
        keys = pygame.key.get_pressed()
        if keys[pygame.K_SPACE]:
            player.shoot()

        now = pygame.time.get_ticks()
        if now - last_spawn >= spawn_delay:
            enemy = Enemy()
            enemies.add(enemy)
            all_sprites.add(enemy)
            last_spawn = now
            spawn_delay = max(250, spawn_delay - 3)

        all_sprites.update()

        hits = pygame.sprite.groupcollide(enemies, bullets, True, True)
        score += len(hits) * 10

        enemy_hits = pygame.sprite.spritecollide(player, enemies, True)
        if enemy_hits:
            player.health -= len(enemy_hits)
            if player.health <= 0:
                game_over = True

    screen.fill((12, 20, 50))

    for y in range(0, HEIGHT, 40):
        pygame.draw.line(screen, (25, 35, 70), (0, y), (WIDTH, y), 1)

    all_sprites.draw(screen)
    draw_text(f"Diem: {score}", 30, small_font)
    draw_text(f"Mang: {player.health}", 60, small_font)
    draw_text("WASD/Phim mui ten: Di chuyen | SPACE: Ban | ESC: Thoat",
              HEIGHT - 20, small_font)

    if game_over:
        overlay = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
        overlay.fill((0, 0, 0, 180))
        screen.blit(overlay, (0, 0))
        draw_text("GAME OVER", HEIGHT // 2 - 50)
        draw_text(f"Diem cua ban: {score}", HEIGHT // 2, small_font)
        draw_text("Nhan R de choi lai", HEIGHT // 2 + 40, small_font)

    pygame.display.flip()

pygame.quit()
sys.exit()
