package seeder

import (
	"fmt"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"railhunter/internal/auth"
	"railhunter/internal/model"
	"strings"
)

// ---- Manual seed values: edit here, no environment variables involved. ----

// The first admin account. It is created only while the users table is empty;
// after that the seeder never touches users again, so deleting this account
// later (once another admin exists) is permanent.
const (
	adminPhone    = "09111111111"
	adminPassword = "ChangeMe-Admin-12345" // change before the first start
)

func Run(db *gorm.DB) error {
	if err := SeedAdmin(db); err != nil {
		return err
	}
	return SeedCompanies(db)
}

// SeedAdmin creates the first admin (adminPhone / adminPassword above) only while
// the database has no users at all. Afterwards the seeded admin is an ordinary
// admin account: it can be deleted (as long as another admin exists) and is
// not created again on the next start.
func SeedAdmin(db *gorm.DB) error {
	phone := strings.TrimSpace(adminPhone)
	var total int64
	if err := db.Model(&model.User{}).Count(&total).Error; err != nil {
		return fmt.Errorf("count users: %w", err)
	}
	if total > 0 {
		return nil
	}
	var user model.User
	err := db.Where("phone = ?", phone).First(&user).Error
	if err == nil {
		if !user.IsAdmin {
			return fmt.Errorf("admin phone already belongs to a non-admin user: %s", phone)
		}
		return nil
	}
	if err != gorm.ErrRecordNotFound {
		return fmt.Errorf("find admin user: %w", err)
	}
	user = model.User{ID: uuid.New(), Phone: phone, PasswordHash: auth.HashPassword(adminPassword), IsAdmin: true}
	if err := db.Create(&user).Error; err != nil {
		return fmt.Errorf("create admin user: %w", err)
	}
	return nil
}
func SeedCompanies(db *gorm.DB) error {
	companies := []string{"ریل ترابر سبا", "بن ریل", "ریل سیر کوثر", "ریل پرداز نوآفرین", "رجا", "پارس لاریم", "جوپار", "مهتاب سیر جم", "نورالرضا", "فدک"}
	for _, name := range companies {
		var c model.Company
		err := db.Where("name = ?", name).First(&c).Error
		if err == nil {
			if !c.IsActive {
				if err := db.Model(&c).Update("is_active", true).Error; err != nil {
					return err
				}
			}
			continue
		}
		if err != gorm.ErrRecordNotFound {
			return err
		}
		if err := db.Create(&model.Company{ID: uuid.New(), Name: name, IsActive: true}).Error; err != nil {
			return err
		}
	}
	return nil
}
