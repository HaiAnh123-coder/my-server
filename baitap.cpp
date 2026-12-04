#include <stdio.h>
#include <math.h>

int main() {
    int a, b, c;
    
    // Nhập các hệ số từ bàn phím
    printf("Nhap he so a: ");
    scanf("%d", &a);
    printf("Nhap he so b: ");
    scanf("%d", &b);
    printf("Nhap he so c: ");
    scanf("%d", &c);
    
    // Kiểm tra trường hợp a = 0 (phương trình bậc 1)
    if (a == 0) {
        if (b == 0) {
            if (c == 0) {
                printf("Phuong trinh co vo so nghiem.\n");
            } else {
                printf("Phuong trinh vo nghiem.\n");
            }
        } else {
            double x = -static_cast<double>(c) / b;
            printf("Phuong trinh co 1 nghiem duy nhat: x = %.2f\n", x);
        }
    } 
    // Trường hợp a != 0 (phương trình bậc 2 thực sự)
    else {
        double delta = static_cast<double>(b) * b - 4.0 * a * c;
        
        if (delta < 0) {
            printf("Phuong trinh vo nghiem.\n");
        } else if (delta == 0) {
            double x = -b / (2.0 * a);
            printf("Phuong trinh co nghiem kep: x1 = x2 = %.2f\n", x);
        } else {
            double x1 = (-b + sqrt(delta)) / (2.0 * a);
            double x2 = (-b - sqrt(delta)) / (2.0 * a);
            printf("Phuong trinh co 2 nghiem phan biet:\n");
            printf("x1 = %.2f\n", x1);
            printf("x2 = %.2f\n", x2);
        }
    }
    
    return 0;
}