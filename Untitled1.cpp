#include <stdio.h>
#include <math.h>
// Sử dụng hàm sqrt() để tính căn bậc hai

int main() {
    float a, b, c;
    const float EPS = 1e-6f;

    // Nhập các hệ số từ bàn phím
    printf("Nhap he so a: ");
    scanf("%f", &a);
    printf("Nhap he so b: ");
    scanf("%f", &b);
    printf("Nhap he so c: ");
    scanf("%f", &c);

    // Kiểm tra trường hợp a = 0 (phương trình bậc 1)
    if (fabsf(a) < EPS) {
        if (fabsf(b) < EPS) {
            if (fabsf(c) < EPS) {
                printf("Phuong trinh co vo so nghiem.\n");
            } else {
                printf("Phuong trinh vo nghiem.\n");
            }
        } else {
            float x = -c / b;
            printf("Phuong trinh co 1 nghiem duy nhat: x = %.2f\n", x);
        }
    }
    // Trường hợp a != 0 (phương trình bậc 2 thực sự)
    else {
        float delta = b * b - 4.0f * a * c;

        if (delta < -EPS) {
            printf("Phuong trinh vo nghiem.\n");
        } else if (fabsf(delta) <= EPS) {
            float x = -b / (2.0f * a);
            printf("Phuong trinh co nghiem kep: x1 = x2 = %.2f\n", x);
        } else {
            float x1 = (-b + sqrtf(delta)) / (2.0f * a);
            float x2 = (-b - sqrtf(delta)) / (2.0f * a);
            printf("Phuong trinh co 2 nghiem phan biet:\n");
            printf("x1 = %.2f\n", x1);
            printf("x2 = %.2f\n", x2);
        }
    }

    return 0;
}